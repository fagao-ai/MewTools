import { System } from "mewtools-native";
import type {
  ClipboardFile,
  InstalledPlugin,
  PluginCommandOption,
  PluginFeature,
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
import { matchesSearch, normalizeSearchText, scoreSearchText } from "./pinyin";
import { evaluateExpression } from "./calculator";
import { pluginUseCount, RECENT_VISIBLE, recentItems, usageRevision, usageStats } from "./usage";
import {
  matchesFilesCommand,
  matchesOverCommand,
  matchesRegexCommand,
} from "./command_match";

let cachedApps: SearchItem[] | null = null;

interface RankedItem {
  item: SearchItem;
  score: number;
  order: number;
}

const TYPE_ORDER: Record<SearchItem["type"], number> = {
  app: 0,
  plugin: 1,
  command: 2,
  clipboard: 3,
  calculator: 4,
};

export function getApps(): SearchItem[] {
  if (cachedApps) return cachedApps;
  try {
    const list = JSON.parse(System.scanApps()) as {
      id: string;
      name: string;
      path: string;
      exec?: string;
    }[];
    cachedApps = list.map((app) => ({
      id: `app:${app.id}`,
      name: app.name,
      type: "app" as const,
      path: app.path,
      exec: app.exec,
    }));
  } catch {
    cachedApps = [];
  }
  return cachedApps;
}

function asCommand(value: string | { label?: string }): string {
  return typeof value === "string" ? value : value.label || "";
}

function commandType(feature: PluginFeature, command: string | PluginCommandOption): string {
  if (typeof command === "string") return feature.type || "text";
  return command.type || feature.type || "text";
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

  for (const feature of plugin.manifest.features || []) {
    const commands = feature.cmds || [];
    commands.forEach((rawCommand, index) => {
      const type = commandType(feature, rawCommand);
      const option: PluginCommandOption =
        typeof rawCommand === "string" ? { label: rawCommand } : rawCommand;
      const label = asCommand(rawCommand);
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

      if (type === "over") {
        if (files.length > 0 || image) return;
        const queryMatched = trimmedQuery.length > 0 && matchesOverCommand(trimmedQuery, option);
        const pastedMatched = !!pastedText && matchesOverCommand(pastedText, option);
        if (!queryMatched && !pastedMatched) return;
        if (!queryMatched && !nameMatches(name)) return;
        results.push({
          id,
          name,
          desc,
          type: "command",
          pluginId: plugin.id,
          cmd: feature.code,
          cmdType: "over",
          payload: pastedMatched ? pastedText : trimmedQuery,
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
  const recentIds = new Set(allRecent.map((item) => item.id));

  const pluginItems = plugins()
    .map((plugin) => ({
      id: `plugin:${plugin.id}`,
      name: pluginName(plugin),
      desc: plugin.manifest.description,
      type: "plugin" as const,
      pluginId: plugin.id,
      icon: pluginIcon(plugin),
    }))
    .filter((item) => !recentIds.has(item.id))
    .sort(
      (left, right) =>
        pluginUseCount(right.pluginId) - pluginUseCount(left.pluginId) ||
        left.name.localeCompare(right.name, "zh-Hans-CN"),
    )
    .map((item, index) =>
      index === 0
        ? { ...item, section: "plugins" as const, sectionFirst: true }
        : { ...item, section: "plugins" as const },
    );

  const clipboardItems = clipboardHistory()
    .slice(0, 5)
    .map((item) => ({
      id: `clip:${item.id}`,
      name: item.text.slice(0, 80),
      desc: "剪贴板",
      type: "clipboard" as const,
    }))
    .map((item, index) =>
      index === 0
        ? { ...item, section: "clipboard" as const, sectionFirst: true }
        : { ...item, section: "clipboard" as const },
    );

  return [...recent, ...pluginItems, ...clipboardItems].slice(0, 100);
}

export function filterItems(query: string): SearchItem[] {
  usageRevision();
  const trimmedQuery = query.trim();
  const normalized = normalizeSearchText(trimmedQuery);
  if (!normalized) return emptyQueryItems();

  const rankedNames: RankedItem[] = [];
  const contextItems: SearchItem[] = [];
  let order = 0;

  for (const app of getApps()) {
    const score = scoreSearchText(app.name, normalized);
    if (score === null) continue;
    rankedNames.push({ item: app, score: rankScore(app, score, normalized), order: order++ });
  }

  for (const plugin of plugins()) {
    const name = pluginName(plugin);
    const pluginScore = Math.max(
      scoreSearchText(name, normalized) ?? -Infinity,
      scoreSearchText(plugin.id, normalized) ?? -Infinity,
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

    for (const feature of plugin.manifest.features || []) {
      for (const [index, rawCommand] of (feature.cmds || []).entries()) {
        if (commandType(feature, rawCommand) !== "text") continue;
        const command = asCommand(rawCommand);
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
    const score = scoreSearchText(item.text.slice(0, 200), normalized);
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
