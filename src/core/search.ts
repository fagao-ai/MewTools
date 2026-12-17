import { System } from "mewtools-native";
import type { SearchItem } from "../types";
import { clipboardHistory, plugins } from "./state";
import { pluginName } from "./plugin_loader";
import { matchesSearch } from "./pinyin";
import { evaluateExpression } from "./calculator";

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

export function filterItems(query: string): SearchItem[] {
  const normalized = query.toLowerCase().trim();
  if (!normalized) {
    return [
      ...plugins().map((plugin) => ({
        id: `plugin:${plugin.id}`,
        name: pluginName(plugin),
        desc: plugin.manifest.description,
        type: "plugin" as const,
        pluginId: plugin.id,
        icon: undefined,
      })),
      ...clipboardHistory().slice(0, 5).map((item) => ({
        id: `clip:${item.id}`,
        name: item.text.slice(0, 80),
        desc: "剪贴板",
        type: "clipboard" as const,
      })),
    ];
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
        icon: undefined,
      });
    }
    for (const feature of plugin.manifest.features || []) {
      for (const rawCommand of feature.cmds || []) {
        const command = asCommand(rawCommand);
        if (!matchesSearch(command, normalized)) continue;
        results.push({
          id: `cmd:${plugin.id}:${feature.code}`,
          name: command,
          desc: feature.explain || name,
          type: "command",
          pluginId: plugin.id,
          cmd: feature.code,
        icon: undefined,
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
