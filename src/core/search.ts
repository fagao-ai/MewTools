import { signal } from "nsh";
import { System } from "mewtools-native";
import type {
  ClipboardFile,
  InstalledPlugin,
  PluginCommandOption,
  SearchItem,
} from "../types";
import {
  clipboardFiles,
  clipboardHistory,
  clipboardImage,
  clipboardText,
  plugins,
  recentExpanded,
} from "./state";
import { findPlugin, pluginIcon, pluginName } from "./plugin_loader";
import {
  matchesSearch,
  normalizeSearchText,
  scoreDescriptionText,
  scoreSearchText,
} from "./pinyin";
import { evaluateExpression } from "./calculator";
import { RECENT_VISIBLE, recentItems, usageRevision, usageStats } from "./usage";
import {
  commandLabel,
  commandType,
  matchesFilesCommand,
  matchesOverCommand,
  matchesRegexCommand,
  matchesWindowCommand,
} from "./command_match";
import { activeWindowInfo } from "./active_window";
import { featuresRevision, pluginFeatures } from "./dynamic_features";
import { isPluginEnabled, settings } from "./settings";

let cachedApps: SearchItem[] | null = null;
let appsRefreshScheduled = false;
let appsRefreshTimer: ReturnType<typeof setInterval> | null = null;
const appsRevision = signal(0);

interface RankedItem {
  item: SearchItem;
  score: number;
  order: number;
}

const TYPE_ORDER: Record<SearchItem["type"], number> = {
  app: 0,
  plugin: 1,
  command: 2,
  mainpush: 3,
  clipboard: 4,
  calculator: 5,
  setting: 6,
};

interface ScannedApp {
  id: string;
  name: string;
  path: string;
  exec?: string;
  aliases?: string[];
}

function scanAppsNow(): SearchItem[] {
  try {
    const list = JSON.parse(System.scanApps()) as ScannedApp[];
    return list.map((app) => ({
      id: `app:${app.id}`,
      name: app.name,
      aliases:
        Array.isArray(app.aliases) && app.aliases.length > 0 ? app.aliases : undefined,
      type: "app" as const,
      path: app.path,
      exec: app.exec,
    }));
  } catch {
    return [];
  }
}

function sameApps(left: SearchItem[] | null, right: SearchItem[]): boolean {
  if (!left || left.length !== right.length) return false;
  return left.every((item, index) => {
    const other = right[index];
    if (item.id !== other.id || item.name !== other.name || item.path !== other.path) {
      return false;
    }
    const leftAliases = item.aliases || [];
    const rightAliases = other.aliases || [];
    return (
      leftAliases.length === rightAliases.length &&
      leftAliases.every((alias, aliasIndex) => alias === rightAliases[aliasIndex])
    );
  });
}

export function getApps(): SearchItem[] {
  appsRevision();
  if (!cachedApps) {
    cachedApps = scanAppsNow();
  }
  return cachedApps;
}

export function refreshAppsCache(): void {
  if (appsRefreshScheduled) return;
  appsRefreshScheduled = true;
  setTimeout(() => {
    appsRefreshScheduled = false;
    const next = scanAppsNow();
    const changed = !sameApps(cachedApps, next);
    cachedApps = next;
    if (changed) appsRevision.update((value) => value + 1);
  }, 0);
}

export function refreshAppsOnShow(): void {
  refreshAppsCache();
}

export function startAppsRefreshMonitor(): void {
  refreshAppsCache();
  if (appsRefreshTimer) return;
  appsRefreshTimer = setInterval(refreshAppsCache, 5_000);
}

export function scoreAppItem(item: SearchItem, query: string): number | null {
  let best: number | null = null;
  for (const candidate of [item.name, ...(item.aliases || [])]) {
    const score = scoreSearchText(candidate, query);
    if (score !== null && (best === null || score > best)) best = score;
  }
  return best;
}

function copyFiles(files: ClipboardFile[]): ClipboardFile[] {
  return files.map((file) => ({
    path: file.path,
    name: file.name,
    isDirectory: file.isDirectory,
    isFile: file.isFile ?? !file.isDirectory,
  }));
}

function rankScore(item: SearchItem, baseScore: number, normalizedQuery: string): number {
  const stats = usageStats(item.id, normalizedQuery);
  return (
    baseScore +
    (stats.preferred ? 2000 : 0) +
    Math.min(8, Math.log2(1 + Math.max(0, stats.useCount)))
  );
}

function sortRanked(ranked: RankedItem[]): SearchItem[] {
  return ranked
    .sort(
      (left, right) =>
        right.score - left.score ||
        TYPE_ORDER[left.item.type] - TYPE_ORDER[right.item.type] ||
        left.order - right.order,
    )
    .map((entry) => entry.item);
}

function collectContextItems(
  plugin: InstalledPlugin,
  normalized: string,
  trimmedQuery: string,
): SearchItem[] {
  const results: SearchItem[] = [];
  const pluginTitle = pluginName(plugin);
  const icon = pluginIcon(plugin);
  const files = clipboardFiles();
  const image = clipboardImage();
  const pastedText = clipboardText();
  const nameMatches = (label: string): boolean =>
    !normalized || matchesSearch(label, normalized) || matchesSearch(pluginTitle, normalized);

  for (const feature of pluginFeatures(plugin)) {
    const commands = feature.cmds || [];
    commands.forEach((rawCommand, index) => {
      const type = commandType(feature, rawCommand);
      const option: PluginCommandOption =
        typeof rawCommand === "string" ? { label: rawCommand } : rawCommand;
      const label = commandLabel(rawCommand);
      const desc = feature.explain || pluginTitle;
      const name = label || desc;
      const id = `cmd:${plugin.id}:${feature.code}:${index}:${type}`;

      if (type === "regex") {
        if (typeof rawCommand === "string") return;
        if (!matchesRegexCommand(trimmedQuery, rawCommand)) return;
        results.push({
          id,
          name: label || trimmedQuery,
          desc,
          type: "command",
          pluginId: plugin.id,
          cmd: feature.code,
          cmdType: "regex",
          payload: trimmedQuery,
          icon,
        });
        return;
      }

      if (type === "files") {
        if (!nameMatches(name)) return;
        if (!matchesFilesCommand(files, option)) return;
        results.push({
          id,
          name,
          desc,
          type: "command",
          pluginId: plugin.id,
          cmd: feature.code,
          cmdType: "files",
          payload: copyFiles(files),
          icon,
        });
        return;
      }

      if (type === "img") {
        if (!image || !nameMatches(name)) return;
        results.push({
          id,
          name,
          desc,
          type: "command",
          pluginId: plugin.id,
          cmd: feature.code,
          cmdType: "img",
          payload: image,
          icon,
        });
        return;
      }

      if (type === "window") {
        if (!trimmedQuery || !nameMatches(name)) return;
        const windowInfo = activeWindowInfo();
        if (!matchesWindowCommand(windowInfo, option)) return;
        results.push({
          id,
          name,
          desc: `窗口命令 · ${windowInfo?.app || pluginTitle}`,
          type: "command",
          pluginId: plugin.id,
          cmd: feature.code,
          cmdType: "window",
          payload: windowInfo,
          icon,
        });
        return;
      }

      if (type === "over") {
        if (files.length > 0 || image) return;
        const queryMatched = trimmedQuery.length > 0 && matchesOverCommand(trimmedQuery, option);
        const pastedMatched = !!pastedText && matchesOverCommand(pastedText, option);
        if (!queryMatched && !pastedMatched) return;
        const commandNameMatched = nameMatches(name);
        if (!queryMatched && !commandNameMatched) return;
        const useClipboard = pastedMatched && (!queryMatched || commandNameMatched);
        results.push({
          id,
          name,
          desc,
          type: "command",
          pluginId: plugin.id,
          cmd: feature.code,
          cmdType: "over",
          payload: useClipboard ? pastedText : trimmedQuery,
          icon,
        });
      }
    });
  }
  return results;
}

function emptyQueryItems(): SearchItem[] {
  const allRecent = recentItems(60)
    .map((item) => {
      if ((item.type === "plugin" || item.type === "command") && item.pluginId) {
        if (!isPluginEnabled(item.pluginId)) return null;
        const plugin = findPlugin(item.pluginId);
        if (!plugin) return null;
        return { ...item, icon: pluginIcon(plugin) };
      }
      return item;
    })
    .filter((item): item is SearchItem => item !== null);
  const recentTotal = allRecent.length;
  const recentVisible = recentExpanded() ? allRecent : allRecent.slice(0, RECENT_VISIBLE);
  const recent = recentVisible.map((item, index) =>
    index === 0
      ? { ...item, section: "recent" as const, sectionFirst: true, sectionTotal: recentTotal }
      : { ...item, section: "recent" as const },
  );
  return recent;
}

export function filterItems(query: string): SearchItem[] {
  usageRevision();
  featuresRevision();
  settings();
  const trimmedQuery = query.trim();
  const normalized = normalizeSearchText(trimmedQuery);
  if (!normalized) return emptyQueryItems();

  const rankedNames: RankedItem[] = [];
  const contextItems: SearchItem[] = [];
  let order = 0;

  for (const app of getApps()) {
    const score = scoreAppItem(app, normalized);
    if (score === null) continue;
    rankedNames.push({ item: app, score: rankScore(app, score, normalized), order: order++ });
  }

  for (const plugin of plugins()) {
    if (!isPluginEnabled(plugin.id)) continue;
    const name = pluginName(plugin);
    const pluginScore = Math.max(
      scoreSearchText(name, normalized) ?? -Infinity,
      scoreSearchText(plugin.id, normalized, { allowSubsequence: false }) ?? -Infinity,
    );
    if (Number.isFinite(pluginScore)) {
      const item: SearchItem = {
        id: `plugin:${plugin.id}`,
        name,
        desc: plugin.manifest.description,
        type: "plugin",
        pluginId: plugin.id,
        icon: pluginIcon(plugin),
      };
      rankedNames.push({
        item,
        score: rankScore(item, pluginScore, normalized),
        order: order++,
      });
    }

    for (const feature of pluginFeatures(plugin)) {
      for (const [index, rawCommand] of (feature.cmds || []).entries()) {
        if (commandType(feature, rawCommand) !== "text") continue;
        const command = commandLabel(rawCommand);
        const score = scoreSearchText(command, normalized);
        if (score === null) continue;
        let payload: unknown = "";
        if (command && trimmedQuery.toLowerCase().startsWith(command.toLowerCase())) {
          payload = trimmedQuery.slice(command.length).trim();
        }
        const item: SearchItem = {
          id: `cmd:${plugin.id}:${feature.code}:${index}`,
          name: command,
          desc: feature.explain || name,
          type: "command",
          pluginId: plugin.id,
          cmd: feature.code,
          cmdType: "text",
          payload,
          icon: pluginIcon(plugin),
        };
        rankedNames.push({ item, score: rankScore(item, score, normalized), order: order++ });
      }
    }
    contextItems.push(...collectContextItems(plugin, normalized, trimmedQuery));
  }

  const settingsScore = Math.max(
    scoreSearchText("Mewtools 设置", normalized) ?? -Infinity,
    scoreSearchText("设置", normalized) ?? -Infinity,
    scoreSearchText("settings", normalized) ?? -Infinity,
  );
  if (Number.isFinite(settingsScore)) {
    const item: SearchItem = {
      id: "setting:open",
      name: "Mewtools 设置",
      desc: "快捷键、插件管理与启动设置",
      type: "setting",
      value: "general",
    };
    rankedNames.push({
      item,
      score: rankScore(item, settingsScore, normalized),
      order: order++,
    });
  }

  const pluginManagerScore = Math.max(
    scoreSearchText("插件管理", normalized) ?? -Infinity,
    scoreSearchText("管理插件", normalized) ?? -Infinity,
    scoreSearchText("plugins", normalized) ?? -Infinity,
  );
  if (Number.isFinite(pluginManagerScore)) {
    const item: SearchItem = {
      id: "setting:plugins",
      name: "插件管理",
      desc: "启用、禁用、清理和卸载插件",
      type: "setting",
      value: "plugins",
    };
    rankedNames.push({
      item,
      score: rankScore(item, pluginManagerScore, normalized),
      order: order++,
    });
  }

  const pluginMarketScore = Math.max(
    scoreSearchText("插件市场", normalized) ?? -Infinity,
    scoreSearchText("插件商城", normalized) ?? -Infinity,
    scoreSearchText("market", normalized) ?? -Infinity,
  );
  if (Number.isFinite(pluginMarketScore)) {
    const item: SearchItem = {
      id: "setting:market",
      name: "插件市场",
      desc: "浏览、安装和更新 ZTools 插件",
      type: "setting",
      value: "market",
    };
    rankedNames.push({
      item,
      score: rankScore(item, pluginMarketScore, normalized),
      order: order++,
    });
  }

  const bestMatches: RankedItem[] = [];
  const recommendations: RankedItem[] = [];
  contextItems.forEach((item, index) => {
    const nameScore = scoreSearchText(item.name, normalized) ?? 0;
    const entry = { item, score: rankScore(item, nameScore, normalized), order: index };
    if (item.cmdType === "over") recommendations.push(entry);
    else bestMatches.push(entry);
  });

  const clipboardMatches: RankedItem[] = [];
  clipboardHistory().forEach((item, index) => {
    const score = scoreDescriptionText(item.text.slice(0, 200), normalized);
    if (score === null) return;
    clipboardMatches.push({
      item: {
        id: `clip:${item.id}`,
        name: item.text.slice(0, 80),
        desc: "剪贴板",
        type: "clipboard",
      },
      score,
      order: index,
    });
  });

  const results: SearchItem[] = [];
  const calculated = evaluateExpression(query);
  if (calculated !== null) {
    results.push({
      id: `calc:${trimmedQuery}`,
      name: calculated,
      desc: `计算器 · ${trimmedQuery}`,
      type: "calculator",
      value: calculated,
    });
  }
  results.push(
    ...sortRanked(rankedNames),
    ...sortRanked(bestMatches),
    ...sortRanked(recommendations),
    ...sortRanked(clipboardMatches),
  );

  const seen = new Set<string>();
  return results
    .filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    })
    .slice(0, 100);
}
