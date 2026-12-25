import { signal } from "nsh";
import { DocumentStore, System } from "mewtools-native";
import type {
  InstalledPlugin,
  MarketDownloadState,
  MarketInstallResult,
  MarketPlugin,
  MarketStorefront,
} from "../types";
import {
  asArray,
  asRecord,
  buildMarketCatalogSnapshot,
  comparePluginVersions,
  dedupePlugins,
  isMarketPluginSupported,
  marketPlatform,
  numberField,
  parsePluginList,
  shuffleCopy,
  stringField,
} from "./market_parse";
import { loadPlugins } from "./plugin_loader";
import {
  launchPlugin,
  openPluginDirectory,
  stopPlugin,
  uninstallPlugin,
} from "./plugin_admin";
import {
  normalizeSearchText,
  scoreDescriptionText,
  scoreSearchText,
} from "./pinyin";
import { settings, updateSettings } from "./settings";
import { plugins } from "./state";

export {
  buildMarketCatalogSnapshot,
  comparePluginVersions,
  isMarketPluginSupported,
  parseMarketPlugin,
} from "./market_parse";

const API_BASE = "https://z-tools.top/api/market";
const CACHE_NAMESPACE = "plugin-market";
const CACHE_KEY = "catalog-v1";
const CACHE_TTL = 10 * 60 * 1000;
const REQUEST_TIMEOUT = 12_000;
const MAX_SEARCH_RESULTS = 80;
const DOWNLOAD_CHUNK_BYTES = 256 * 1024;

export const marketPlugins = signal<MarketPlugin[]>([]);
export const marketStorefront = signal<MarketStorefront | null>(null);
export const marketLoading = signal(false);
export const marketError = signal("");
export const marketLoadedAt = signal(0);
export const marketDownloadStates = signal<Record<string, MarketDownloadState>>({});
export const marketInstallingPlugin = signal("");
export const marketNotice = signal<{
  text: string;
  tone: "info" | "ok" | "error";
} | null>(null);

interface MarketCachePayload {
  catalog: unknown;
  recommendations: unknown;
  popular: unknown;
  recent: unknown;
  fetchedAt: number;
}

interface ActiveDownload {
  pluginName: string;
  taskId: string;
  controller: AbortController;
}

let activeDownload: ActiveDownload | null = null;

function readMarketCache(): MarketCachePayload | null {
  try {
    const raw: unknown = JSON.parse(DocumentStore.storageGet(CACHE_NAMESPACE, CACHE_KEY));
    const record = asRecord(raw);
    if (!record) return null;
    const fetchedAt = numberField(record, "fetchedAt");
    if (!fetchedAt || !("catalog" in record)) return null;
    return {
      catalog: record.catalog,
      recommendations: record.recommendations,
      popular: record.popular,
      recent: record.recent,
      fetchedAt,
    };
  } catch {
    return null;
  }
}

function writeMarketCache(payload: MarketCachePayload): void {
  try {
    DocumentStore.storagePut(CACHE_NAMESPACE, CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Cache persistence is best-effort.
  }
}

function hydrateMarketCache(): void {
  if (marketLoadedAt() > 0) return;
  const cached = readMarketCache();
  if (!cached) return;
  const snapshot = buildMarketCatalogSnapshot(
    cached.catalog,
    cached.recommendations,
    cached.popular,
    cached.recent,
    cached.fetchedAt,
  );
  if (snapshot.plugins.length === 0) return;
  marketPlugins.set(snapshot.plugins);
  marketStorefront.set(snapshot.storefront);
  marketLoadedAt.set(snapshot.fetchedAt);
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return fallback;
}

async function fetchJson(path: string, signal?: AbortSignal): Promise<unknown> {
  const controller = signal ? null : new AbortController();
  const timeout = controller
    ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT)
    : null;
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: signal ?? controller?.signal,
    });
    if (!response.ok) throw new Error(`插件市场请求失败（HTTP ${response.status}）`);
    const payload: unknown = await response.json();
    return payload;
  } finally {
    if (timeout !== null) clearTimeout(timeout);
  }
}

function settled<T>(promise: Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  return promise.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
}

async function refreshMarketCatalog(): Promise<void> {
  if (marketLoading()) return;
  marketLoading.set(true);
  marketError.set("");
  const query = `platform=${encodeURIComponent(marketPlatform())}`;
  try {
    const [catalogResult, recommendationsResult, popularResult, recentResult] =
      await Promise.all([
        settled(fetchJson(`/plugins?limit=12&${query}`)),
        settled(fetchJson(`/plugins/recommendations?limit=12&${query}`)),
        settled(fetchJson(`/plugins/rankings?type=popular&${query}`)),
        settled(fetchJson(`/plugins/rankings?type=recent&${query}`)),
      ]);
    if (!catalogResult.ok) {
      throw catalogResult.error;
    }
    const fetchedAt = Date.now();
    const snapshot = buildMarketCatalogSnapshot(
      catalogResult.value,
      recommendationsResult.ok ? recommendationsResult.value : null,
      popularResult.ok ? popularResult.value : null,
      recentResult.ok ? recentResult.value : null,
      fetchedAt,
    );
    if (snapshot.plugins.length === 0) {
      marketError.set("插件市场暂时没有可用插件");
      return;
    }
    marketPlugins.set(snapshot.plugins);
    marketStorefront.set(snapshot.storefront);
    marketLoadedAt.set(fetchedAt);
    writeMarketCache({
      catalog: catalogResult.value,
      recommendations: recommendationsResult.ok ? recommendationsResult.value : null,
      popular: popularResult.ok ? popularResult.value : null,
      recent: recentResult.ok ? recentResult.value : null,
      fetchedAt,
    });
  } catch (error) {
    if (marketPlugins().length > 0) {
      marketError.set("暂时无法连接插件市场，已显示本地缓存");
    } else {
      marketError.set(errorMessage(error, "插件市场加载失败"));
    }
  } finally {
    marketLoading.set(false);
  }
}

export async function ensureMarketCatalog(force = false): Promise<void> {
  if (marketLoading()) return;
  if (!force) {
    hydrateMarketCache();
    if (marketLoadedAt() > 0 && Date.now() - marketLoadedAt() < CACHE_TTL) return;
  }
  await refreshMarketCatalog();
}

export async function refreshMarketRecommendations(): Promise<void> {
  if (marketLoading()) return;
  marketLoading.set(true);
  try {
    const raw = await fetchJson(
      `/plugins/recommendations?limit=12&platform=${encodeURIComponent(marketPlatform())}`,
    );
    const items = parsePluginList(asRecord(raw)?.items);
    if (items.length === 0) return;
    const merged = dedupePlugins([...marketPlugins(), ...items]);
    const byName = new Map(merged.map((plugin) => [plugin.name, plugin]));
    const resolved = shuffleCopy(items)
      .map((plugin) => byName.get(plugin.name) ?? plugin)
      .filter(isMarketPluginSupported);
    marketPlugins.set(merged);
    const storefront = marketStorefront();
    if (!storefront) return;
    marketStorefront.set({
      ...storefront,
      sections: storefront.sections.map((section) =>
        section.type === "random" ? { ...section, plugins: resolved } : section,
      ),
    });
  } catch (error) {
    marketNotice.set({
      text: errorMessage(error, "推荐插件刷新失败"),
      tone: "error",
    });
  } finally {
    marketLoading.set(false);
  }
}

export function findMarketPluginForInstalled(
  plugin: InstalledPlugin,
): MarketPlugin | undefined {
  const manifestName = plugin.manifest.name?.trim();
  const list = marketPlugins();
  if (manifestName) {
    const byName = list.find((item) => item.name === manifestName);
    if (byName) return byName;
  }
  const byId = list.find((item) => item.name === plugin.id);
  if (byId) return byId;
  const title = (plugin.manifest.pluginName || plugin.manifest.title || "").trim();
  if (!title) return undefined;
  return list.find((item) => item.title === title);
}

export function findInstalledPluginForMarket(
  plugin: MarketPlugin,
): InstalledPlugin | undefined {
  return plugins().find(
    (item) =>
      item.manifest.name === plugin.name ||
      item.id === plugin.name ||
      item.manifest.title === plugin.name,
  );
}

export function hasMarketUpdate(plugin: InstalledPlugin): boolean {
  const market = findMarketPluginForInstalled(plugin);
  if (!market) return false;
  const local = plugin.manifest.version || "0.0.0";
  return comparePluginVersions(local, market.version) < 0;
}

export function searchMarketPlugins(queryText: string): MarketPlugin[] {
  const normalized = normalizeSearchText(queryText);
  if (!normalized) return [];
  return marketPlugins()
    .map((plugin, order) => ({
      plugin,
      order,
      score: Math.max(
        scoreSearchText(plugin.title, normalized) ?? -Infinity,
        scoreSearchText(plugin.name, normalized) ?? -Infinity,
        scoreDescriptionText(plugin.description, normalized) ?? -Infinity,
        scoreDescriptionText(plugin.author, normalized) ?? -Infinity,
        scoreDescriptionText(plugin.categoryTitle, normalized) ?? -Infinity,
      ),
    }))
    .filter((entry) => Number.isFinite(entry.score))
    .sort(
      (left, right) =>
        right.score - left.score ||
        right.plugin.downloadCount - left.plugin.downloadCount ||
        left.order - right.order,
    )
    .slice(0, MAX_SEARCH_RESULTS)
    .map((entry) => entry.plugin);
}

export function openMarketLink(url: string): boolean {
  const value = url.trim();
  if (!/^https?:\/\//i.test(value)) return false;
  return System.openUrl(value);
}

function setDownloadState(pluginName: string, state: MarketDownloadState): void {
  marketDownloadStates.update((current) => ({
    ...current,
    [pluginName]: state,
  }));
}

function clearDownloadState(pluginName: string): void {
  marketDownloadStates.update((current) => {
    if (!(pluginName in current)) return current;
    const next = { ...current };
    delete next[pluginName];
    return next;
  });
}

function parseInstallResult(raw: string): MarketInstallResult {
  try {
    const record = asRecord(JSON.parse(raw) as unknown);
    if (!record) return { ok: false, error: "安装结果无效" };
    return {
      ok: record.ok === true,
      id: stringField(record, "id") || undefined,
      name: stringField(record, "name") || undefined,
      title: stringField(record, "title") || undefined,
      version: stringField(record, "version") || undefined,
      dir: stringField(record, "dir") || undefined,
      error: stringField(record, "error") || undefined,
    };
  } catch {
    return { ok: false, error: "安装结果解析失败" };
  }
}

function clearUninstalledMarks(keys: Array<string | undefined>): void {
  const current = settings().uninstalledPlugins;
  if (current.length === 0) return;
  const targets = new Set(keys.filter((key): key is string => !!key));
  const next = current.filter((key) => !targets.has(key));
  if (next.length !== current.length) {
    updateSettings({ uninstalledPlugins: next });
  }
}

function sanitizeTaskId(name: string): string {
  const value = name
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  return value || "plugin";
}

function encodeBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64");
}

function isAllowedDownloadUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    return (
      host === "z-tools.top" ||
      host.endsWith(".z-tools.top") ||
      host === "zosen.link" ||
      host.endsWith(".zosen.link")
    );
  } catch {
    return false;
  }
}

function parseDownloadUrls(value: unknown): { zip: string; zpx: string } {
  const record = asRecord(value) ?? {};
  return {
    zip: stringField(record, "downloadUrl"),
    zpx: stringField(record, "zpxDownloadUrl"),
  };
}

async function downloadArchive(
  url: string,
  taskId: string,
  pluginName: string,
  signal: AbortSignal,
): Promise<void> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`插件下载失败（HTTP ${response.status}）`);
  }
  const totalBytes = Math.max(0, Number(response.headers.get("content-length") || "0"));
  let receivedBytes = 0;
  let first = true;
  const writeChunk = (chunk: Uint8Array) => {
    if (chunk.byteLength === 0) return;
    for (let offset = 0; offset < chunk.byteLength; offset += DOWNLOAD_CHUNK_BYTES) {
      const part = chunk.subarray(
        offset,
        Math.min(offset + DOWNLOAD_CHUNK_BYTES, chunk.byteLength),
      );
      if (!System.pluginDownloadWrite(taskId, encodeBase64(part), first)) {
        throw new Error("无法写入插件下载文件");
      }
      first = false;
      receivedBytes += part.byteLength;
      const progress =
        totalBytes > 0
          ? Math.min(99, Math.round((receivedBytes / totalBytes) * 100))
          : null;
      setDownloadState(pluginName, {
        status: "downloading",
        progress,
        receivedBytes,
        totalBytes,
      });
    }
  };
  if (response.body) {
    const reader = response.body.getReader();
    for (;;) {
      const result = await reader.read();
      if (result.done) break;
      if (result.value) writeChunk(result.value);
    }
  } else {
    writeChunk(new Uint8Array(await response.arrayBuffer()));
  }
  if (first) throw new Error("插件包内容为空");
}

export interface MarketInstallOutcome {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
}

export async function installMarketPlugin(
  plugin: MarketPlugin,
): Promise<MarketInstallOutcome> {
  if (!isMarketPluginSupported(plugin)) {
    const error = "当前平台暂不支持该插件";
    marketNotice.set({ text: error, tone: "error" });
    return { ok: false, error };
  }
  if (
    activeDownload?.pluginName === plugin.name &&
    marketDownloadStates()[plugin.name]?.status === "downloading"
  ) {
    cancelMarketDownload(plugin.name);
    return { ok: false, cancelled: true };
  }
  if (activeDownload) {
    const error = "已有插件正在安装，请稍候";
    marketNotice.set({ text: error, tone: "error" });
    return { ok: false, error };
  }

  const taskId = `${sanitizeTaskId(plugin.name)}-${Date.now()}`;
  const controller = new AbortController();
  activeDownload = { pluginName: plugin.name, taskId, controller };
  marketInstallingPlugin.set(plugin.name);
  marketNotice.set(null);
  setDownloadState(plugin.name, {
    status: "downloading",
    progress: 0,
    receivedBytes: 0,
    totalBytes: 0,
  });

  try {
    const info = parseDownloadUrls(
      await fetchJson(
        `/plugins/download?name=${encodeURIComponent(plugin.name)}`,
        controller.signal,
      ),
    );
    const downloadUrl = [info.zpx, info.zip].find(
      (url) => url && isAllowedDownloadUrl(url),
    );
    if (!downloadUrl) throw new Error("插件下载地址无效");
    await downloadArchive(downloadUrl, taskId, plugin.name, controller.signal);
    setDownloadState(plugin.name, {
      status: "installing",
      progress: 100,
      receivedBytes: 0,
      totalBytes: 0,
    });
    const existing = findInstalledPluginForMarket(plugin);
    if (existing) stopPlugin(existing.id);
    const result = parseInstallResult(await System.pluginDownloadInstall(taskId));
    if (!result.ok) throw new Error(result.error || "插件安装失败");
    clearUninstalledMarks([result.id, plugin.name, plugin.title]);
    await loadPlugins();
    setDownloadState(plugin.name, {
      status: "success",
      progress: 100,
      receivedBytes: 0,
      totalBytes: 0,
    });
    const label = plugin.title || plugin.name;
    marketNotice.set({ text: `已安装「${label}」`, tone: "ok" });
    setTimeout(() => {
      if (marketDownloadStates()[plugin.name]?.status === "success") {
        clearDownloadState(plugin.name);
      }
    }, 1400);
    return { ok: true };
  } catch (error) {
    if (controller.signal.aborted) {
      setDownloadState(plugin.name, {
        status: "cancelled",
        progress: null,
        receivedBytes: 0,
        totalBytes: 0,
      });
      setTimeout(() => {
        if (marketDownloadStates()[plugin.name]?.status === "cancelled") {
          clearDownloadState(plugin.name);
        }
      }, 800);
      return { ok: false, cancelled: true, error: "已取消下载" };
    }
    const message = errorMessage(error, "插件安装失败");
    setDownloadState(plugin.name, {
      status: "error",
      progress: null,
      receivedBytes: 0,
      totalBytes: 0,
      error: message,
    });
    marketNotice.set({ text: `${plugin.title || plugin.name} 安装失败：${message}`, tone: "error" });
    return { ok: false, error: message };
  } finally {
    System.pluginDownloadRemove(taskId);
    if (activeDownload?.taskId === taskId) activeDownload = null;
    if (marketInstallingPlugin() === plugin.name) marketInstallingPlugin.set("");
  }
}

export function cancelMarketDownload(pluginName: string): boolean {
  if (!activeDownload || activeDownload.pluginName !== pluginName) return false;
  activeDownload.controller.abort();
  return true;
}

export async function updateAllMarketPlugins(): Promise<{
  total: number;
  updated: number;
  failed: number;
  errors: string[];
}> {
  const targets = plugins()
    .filter(hasMarketUpdate)
    .map((plugin) => findMarketPluginForInstalled(plugin))
    .filter((plugin): plugin is MarketPlugin => !!plugin);
  let updated = 0;
  let failed = 0;
  const errors: string[] = [];
  for (let index = 0; index < targets.length; index += 1) {
    const target = targets[index];
    marketNotice.set({
      text: `正在更新 ${index + 1}/${targets.length}：${target.title || target.name}`,
      tone: "info",
    });
    const result = await installMarketPlugin(target);
    if (result.ok) {
      updated += 1;
    } else if (!result.cancelled) {
      failed += 1;
      errors.push(`${target.title || target.name}: ${result.error || "更新失败"}`);
    }
  }
  if (targets.length > 0) {
    marketNotice.set({
      text:
        failed === 0
          ? `已更新 ${updated} 个插件`
          : `更新完成：成功 ${updated} 个，失败 ${failed} 个`,
      tone: failed === 0 ? "ok" : "error",
    });
  }
  return { total: targets.length, updated, failed, errors };
}

export async function importLocalPluginArchive(): Promise<MarketInstallOutcome> {
  try {
    const raw = await System.pickPaths(
      JSON.stringify({
        title: "导入本地插件",
        properties: ["openFile"],
        filters: [{ name: "插件包", extensions: ["zpx", "zip", "asar"] }],
      }),
    );
    const record = asRecord(JSON.parse(raw) as unknown);
    if (!record) return { ok: false, error: "无法打开文件选择器" };
    if (record.cancelled === true) return { ok: false, cancelled: true };
    const paths = asArray(record.paths)
      .filter((value): value is string => typeof value === "string" && value.length > 0);
    if (!paths[0]) {
      return {
        ok: false,
        error: stringField(record, "error") || "未选择插件包",
      };
    }
    const result = parseInstallResult(await System.installPluginArchive(paths[0]));
    if (!result.ok) {
      const error = result.error || "插件导入失败";
      marketNotice.set({ text: error, tone: "error" });
      return { ok: false, error };
    }
    clearUninstalledMarks([result.id, result.name, result.title]);
    await loadPlugins();
    marketNotice.set({
      text: `已导入「${result.title || result.name || result.id || "插件"}」`,
      tone: "ok",
    });
    return { ok: true };
  } catch (error) {
    const message = errorMessage(error, "插件导入失败");
    marketNotice.set({ text: message, tone: "error" });
    return { ok: false, error: message };
  }
}

export async function uninstallMarketPlugin(
  plugin: MarketPlugin,
): Promise<MarketInstallOutcome> {
  const installed = findInstalledPluginForMarket(plugin);
  if (!installed) return { ok: false, error: "插件未安装" };
  await uninstallPlugin(installed.id);
  marketNotice.set({
    text: `已卸载「${plugin.title || plugin.name}」`,
    tone: "ok",
  });
  return { ok: true };
}

export function openMarketPlugin(
  plugin: MarketPlugin,
): { ok: boolean; error?: string } {
  const installed = findInstalledPluginForMarket(plugin);
  if (!installed) return { ok: false, error: "插件尚未安装" };
  return launchPlugin(installed.id);
}

export function openMarketPluginDirectory(plugin: MarketPlugin): boolean {
  const installed = findInstalledPluginForMarket(plugin);
  if (!installed) return false;
  openPluginDirectory(installed.id);
  return true;
}
