import { signal } from "nsh";
import { System } from "mewtools-native";
import type {
  InstalledPlugin,
  MainPushAction,
  MainPushResult,
  PluginCommandOption,
  PluginFeature,
  SearchItem,
} from "../types";
import { clipboardFiles, clipboardImage, clipboardText, plugins } from "./state";
import { pluginFeatures } from "./dynamic_features";
import { isPluginEnabled } from "./settings";
import {
  commandLabel,
  commandType,
  matchesFilesCommand,
  matchesOverCommand,
  matchesRegexCommand,
  matchesWindowCommand,
} from "./command_match";
import { activeWindowInfo } from "./active_window";
import { normalizeSearchText, scoreSearchText } from "./pinyin";
import { pluginIcon, pluginName, pluginWebviewSrc } from "./plugin_loader";
import { postToPluginWindow } from "./browser_windows";

interface MainPushHost {
  pluginId: string;
  windowId: string;
  loaded: boolean;
  registered: boolean;
  hasSelect: boolean;
  waiters: Array<(ready: boolean) => void>;
}

interface MainPushCandidate {
  plugin: InstalledPlugin;
  feature: PluginFeature;
  action: MainPushAction;
}

const hosts = new Map<string, MainPushHost>();
const pendingQueries = new Map<
  string,
  { pluginId: string; resolve: (results: MainPushResult[]) => void }
>();
const pendingSelects = new Map<
  string,
  { pluginId: string; resolve: (shouldEnter: boolean) => void }
>();

export const mainPushItems = signal<SearchItem[]>([]);
let requestSequence = 0;
let querySequence = 0;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let lastQuery = "";

function hashString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

export function mainPushHostId(pluginId: string): string {
  return `mainpush-${pluginId}`;
}

export function mainPushWebContentsId(pluginId: string): number {
  return 100_000 + (hashString(pluginId) % 800_000);
}

export function pluginSupportsMainPush(plugin: InstalledPlugin): boolean {
  if (!isPluginEnabled(plugin.id)) return false;
  if (!pluginWebviewSrc(plugin)) return false;
  return pluginFeatures(plugin).some((feature) => feature.mainPush === true);
}

export function registerMainPushHost(pluginId: string): void {
  const windowId = mainPushHostId(pluginId);
  let host = hosts.get(pluginId);
  if (!host) {
    host = {
      pluginId,
      windowId,
      loaded: false,
      registered: false,
      hasSelect: false,
      waiters: [],
    };
    hosts.set(pluginId, host);
  }
  System.registerPluginWindow(pluginId, windowId);
}

export function unregisterMainPushHost(pluginId: string): void {
  const host = hosts.get(pluginId);
  if (!host) return;
  System.unregisterPluginWindow(pluginId, host.windowId);
  for (const waiter of host.waiters.splice(0)) waiter(false);
  hosts.delete(pluginId);
  for (const [requestId, pending] of [...pendingQueries.entries()]) {
    if (pending.pluginId !== pluginId) continue;
    pendingQueries.delete(requestId);
    pending.resolve([]);
  }
  for (const [requestId, pending] of [...pendingSelects.entries()]) {
    if (pending.pluginId !== pluginId) continue;
    pendingSelects.delete(requestId);
    pending.resolve(false);
  }
  const remaining = mainPushItems().filter((item) => item.pluginId !== pluginId);
  if (remaining.length !== mainPushItems().length) mainPushItems.set(remaining);
}

export function markMainPushHostLoaded(pluginId: string): void {
  const host = hosts.get(pluginId);
  if (host) host.loaded = true;
}

export function registerMainPushCallbacks(
  pluginId: string,
  windowId: string,
  info: { query?: boolean; select?: boolean },
): void {
  const host = hosts.get(pluginId);
  if (!host || host.windowId !== windowId) return;
  host.registered = info.query === true;
  host.hasSelect = info.select === true;
  if (host.registered) {
    for (const waiter of host.waiters.splice(0)) waiter(true);
    if (lastQuery && mainPushItems().length === 0) {
      void refreshMainPush(lastQuery, true);
    }
  }
}

function waitForMainPushReady(pluginId: string, timeoutMs: number): Promise<boolean> {
  const host = hosts.get(pluginId);
  if (!host) return Promise.resolve(false);
  if (host.registered) return Promise.resolve(true);
  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const finish = (ready: boolean) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(ready);
    };
    timer = setTimeout(() => {
      const current = hosts.get(pluginId);
      if (current) current.waiters = current.waiters.filter((waiter) => waiter !== finish);
      finish(false);
    }, timeoutMs);
    host.waiters.push(finish);
  });
}

function resolveMainPushIcon(plugin: InstalledPlugin, icon: string | undefined): string | undefined {
  if (!icon) return pluginIcon(plugin);
  if (/^(data:|https?:)/i.test(icon)) return icon;
  const clean = icon.split(/[?#]/)[0].replace(/^\.?\//, "");
  const data = System.pluginAssetDataUrl(plugin.id, clean);
  return data || pluginIcon(plugin);
}

function queryFeatureMainPush(
  plugin: InstalledPlugin,
  feature: PluginFeature,
  action: MainPushAction,
): Promise<MainPushResult[]> {
  return waitForMainPushReady(plugin.id, 1200).then((ready) => {
    const host = hosts.get(plugin.id);
    if (!ready || !host) return [];
    const requestId = `mpq-${++requestSequence}`;
    return new Promise<MainPushResult[]>((resolve) => {
      const timer = setTimeout(() => {
        pendingQueries.delete(requestId);
        resolve([]);
      }, 1800);
      pendingQueries.set(requestId, {
        pluginId: plugin.id,
        resolve: (results) => {
          clearTimeout(timer);
          resolve(results);
        },
      });
      postToPluginWindow(plugin.id, host.windowId, {
        method: "__mainPushQuery",
        payload: { requestId, action },
      });
    });
  });
}

export function resolveMainPushQuery(pluginId: string, requestId: string, raw: unknown): void {
  const pending = pendingQueries.get(requestId);
  if (!pending) return;
  pendingQueries.delete(requestId);
  if (pending.pluginId !== pluginId) {
    pending.resolve([]);
    return;
  }
  const list = Array.isArray(raw) ? raw : [];
  const results: MainPushResult[] = [];
  for (const entry of list.slice(0, 12)) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const text = record.text == null ? "" : String(record.text);
    const title = record.title == null ? "" : String(record.title);
    if (!text && !title) continue;
    results.push({
      text: text || title,
      title: title || undefined,
      icon: record.icon == null ? undefined : String(record.icon),
    });
  }
  pending.resolve(results);
}

export function resolveMainPushSelect(
  pluginId: string,
  requestId: string,
  shouldEnter: unknown,
): void {
  const pending = pendingSelects.get(requestId);
  if (!pending) return;
  pendingSelects.delete(requestId);
  pending.resolve(pending.pluginId === pluginId && shouldEnter === true);
}

export function selectMainPushItem(item: SearchItem): Promise<boolean> {
  const pluginId = item.pluginId;
  const info = item.mainPush;
  if (!pluginId || !info) return Promise.resolve(false);
  const host = hosts.get(pluginId);
  if (!host || !host.registered) return Promise.resolve(false);
  const requestId = `mps-${++requestSequence}`;
  return new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => {
      pendingSelects.delete(requestId);
      resolve(false);
    }, 1500);
    pendingSelects.set(requestId, {
      pluginId,
      resolve: (value) => {
        clearTimeout(timer);
        resolve(value);
      },
    });
    postToPluginWindow(pluginId, host.windowId, {
      method: "__mainPushSelect",
      payload: {
        requestId,
        selectData: { ...info.action, option: info.option },
      },
    });
  });
}

function matchesMainPushFeature(
  plugin: InstalledPlugin,
  feature: PluginFeature,
  normalizedQuery: string,
  trimmedQuery: string,
): MainPushAction | null {
  const files = clipboardFiles();
  const image = clipboardImage();
  const pastedText = clipboardText();
  const windowInfo = activeWindowInfo();
  const filePayload = files.map((file) => ({
    path: file.path,
    name: file.name,
    isDirectory: file.isDirectory,
    isFile: file.isFile ?? !file.isDirectory,
  }));
  let matchedType: string | null = null;
  for (const raw of feature.cmds || []) {
    const type = commandType(feature, raw);
    const option: PluginCommandOption =
      typeof raw === "string" ? { label: raw } : raw;
    if (type === "text") {
      const label = commandLabel(raw);
      const normalizedLabel = normalizeSearchText(label);
      if (
        normalizedLabel &&
        (normalizedQuery.startsWith(normalizedLabel) ||
          scoreSearchText(label, normalizedQuery) !== null)
      ) {
        matchedType = "text";
        break;
      }
    } else if (type === "regex" && typeof raw !== "string") {
      if (matchesRegexCommand(trimmedQuery, raw)) {
        matchedType = "regex";
        break;
      }
    } else if (type === "over") {
      if (matchesOverCommand(pastedText || trimmedQuery, option)) {
        matchedType = "over";
        break;
      }
    } else if (type === "files") {
      if (files.length > 0 && matchesFilesCommand(files, option)) {
        matchedType = "files";
        break;
      }
    } else if (type === "img") {
      if (image) {
        matchedType = "img";
        break;
      }
    } else if (type === "window") {
      if (matchesWindowCommand(windowInfo, option)) {
        matchedType = "window";
        break;
      }
    }
  }
  if (!matchedType) return null;
  let payload: unknown = matchedType === "over" ? pastedText || trimmedQuery : trimmedQuery;
  if (matchedType === "img") payload = image || "";
  else if (matchedType === "files") payload = filePayload;
  else if (matchedType === "window") payload = windowInfo || "";
  return {
    code: feature.code,
    type: matchedType,
    payload,
    inputState: {
      code: feature.code,
      type: matchedType,
      payload,
      searchQuery: trimmedQuery,
      pastedText,
      pastedFiles: filePayload,
      pastedImage: image,
      windowInfo,
      pluginName: pluginName(plugin),
    },
  };
}

function collectMainPushCandidates(trimmedQuery: string): MainPushCandidate[] {
  const normalized = normalizeSearchText(trimmedQuery);
  if (!normalized) return [];
  const candidates: MainPushCandidate[] = [];
  for (const plugin of plugins()) {
    if (!isPluginEnabled(plugin.id) || !pluginWebviewSrc(plugin)) continue;
    for (const feature of pluginFeatures(plugin)) {
      if (feature.mainPush !== true) continue;
      const action = matchesMainPushFeature(plugin, feature, normalized, trimmedQuery);
      if (action) candidates.push({ plugin, feature, action });
    }
  }
  return candidates;
}

function buildMainPushItems(
  candidate: MainPushCandidate,
  results: MainPushResult[],
): SearchItem[] {
  return results.map((result, index) => {
    const name = result.text || result.title || "";
    const title = result.title && result.title !== name ? result.title : "";
    const desc = title
      ? `${title} · ${pluginName(candidate.plugin)}`
      : candidate.feature.explain || pluginName(candidate.plugin);
    return {
      id: `mainpush:${candidate.plugin.id}:${candidate.feature.code}:${index}:${hashString(`${name}|${title}`)}`,
      name,
      desc,
      type: "mainpush",
      pluginId: candidate.plugin.id,
      cmd: candidate.feature.code,
      cmdType: "mainPush",
      icon: resolveMainPushIcon(candidate.plugin, result.icon),
      section: "dynamic",
      mainPush: {
        option: result,
        action: candidate.action,
        featureCode: candidate.feature.code,
        featureType: candidate.action.type,
      },
    };
  });
}

export async function refreshMainPush(queryText: string, force = false): Promise<void> {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  const trimmed = queryText.trim();
  if (!trimmed) {
    lastQuery = "";
    querySequence += 1;
    if (mainPushItems().length) mainPushItems.set([]);
    return;
  }
  if (trimmed === lastQuery && !force) return;
  lastQuery = trimmed;
  const sequence = ++querySequence;
  if (mainPushItems().length) mainPushItems.set([]);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void (async () => {
      const candidates = collectMainPushCandidates(trimmed);
      if (candidates.length === 0) {
        if (sequence === querySequence) mainPushItems.set([]);
        return;
      }
      const groups = await Promise.all(
        candidates.map(async (candidate) => {
          const results = await queryFeatureMainPush(
            candidate.plugin,
            candidate.feature,
            candidate.action,
          );
          return buildMainPushItems(candidate, results);
        }),
      );
      if (sequence !== querySequence) return;
      const seen = new Set<string>();
      const items = groups
        .flat()
        .filter((item) => {
          if (seen.has(item.id)) return false;
          seen.add(item.id);
          return true;
        })
        .slice(0, 16);
      mainPushItems.set(items);
    })();
  }, 180);
}
