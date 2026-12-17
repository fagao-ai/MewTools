import { System } from "mewtools-native";
import type {
  ClipboardFile,
  InstalledPlugin,
  PluginCommandOption,
  PluginFeature,
  SearchItem,
} from "../types";
import { clipboardFiles, clipboardHistory, clipboardImage, clipboardText, plugins } from "./state";
import { pluginIcon, pluginName } from "./plugin_loader";
import { matchesSearch } from "./pinyin";
import { evaluateExpression } from "./calculator";
import {
  matchesFilesCommand,
  matchesOverCommand,
  matchesRegexCommand,
} from "./command_match";

let cachedApps: SearchItem[] | null = null;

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

function collectContextItems(plugin: InstalledPlugin, normalized: string, trimmedQuery: string): SearchItem[] {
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

export function filterItems(query: string): SearchItem[] {
  const trimmedQuery = query.trim();
  const normalized = trimmedQuery.toLowerCase();
  const contextItems: SearchItem[] = [];
  for (const plugin of plugins()) {
    contextItems.push(...collectContextItems(plugin, normalized, trimmedQuery));
  }

  if (!normalized) {
    return [
      ...contextItems,
      ...plugins().map((plugin) => ({
        id: `plugin:${plugin.id}`,
        name: pluginName(plugin),
        desc: plugin.manifest.description,
        type: "plugin" as const,
        pluginId: plugin.id,
        icon: pluginIcon(plugin),
      })),
      ...clipboardHistory().slice(0, 5).map((item) => ({
        id: `clip:${item.id}`,
        name: item.text.slice(0, 80),
        desc: "剪贴板",
        type: "clipboard" as const,
      })),
    ].slice(0, 100);
  }

  const results: SearchItem[] = [];
  const calculated = evaluateExpression(query);
  if (calculated !== null) {
    results.push({
      id: `calc:${query.trim()}`,
      name: calculated,
      desc: `计算器 · ${query.trim()}`,
      type: "calculator",
      value: calculated,
    });
  }
  results.push(...contextItems);
  for (const app of getApps()) {
    if (matchesSearch(app.name, normalized)) results.push(app);
  }
  for (const plugin of plugins()) {
    const name = pluginName(plugin);
    if (matchesSearch(name, normalized) || matchesSearch(plugin.id, normalized)) {
      results.push({
        id: `plugin:${plugin.id}`,
        name,
        desc: plugin.manifest.description,
        type: "plugin",
        pluginId: plugin.id,
        icon: pluginIcon(plugin),
      });
    }
    for (const feature of plugin.manifest.features || []) {
      for (const [index, rawCommand] of (feature.cmds || []).entries()) {
        if (commandType(feature, rawCommand) !== "text") continue;
        const command = asCommand(rawCommand);
        if (!matchesSearch(command, normalized)) continue;
        let payload: unknown = "";
        if (command && trimmedQuery.toLowerCase().startsWith(command.toLowerCase())) {
          const rest = trimmedQuery.slice(command.length).trim();
          payload = rest;
        }
        results.push({
          id: `cmd:${plugin.id}:${feature.code}:${index}`,
          name: command,
          desc: feature.explain || name,
          type: "command",
          pluginId: plugin.id,
          cmd: feature.code,
          cmdType: "text",
          payload,
          icon: pluginIcon(plugin),
        });
      }
    }
  }
  for (const item of clipboardHistory()) {
    if (matchesSearch(item.text, normalized)) {
      results.push({
        id: `clip:${item.id}`,
        name: item.text.slice(0, 80),
        desc: "剪贴板",
        type: "clipboard",
      });
    }
  }
  return results.slice(0, 100);
}
