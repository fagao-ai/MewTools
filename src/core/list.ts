import { Clipboard } from "nsh";
import type { InstalledPlugin, ListItem } from "../types";
import { activeCmd, activePlugin, listItems, mainWindow, query, selectedListIndex, statusMessage } from "./state";
import { findPlugin, pluginIcon, pluginName, pluginPreload } from "./plugin_loader";
import { sidecarCall } from "./sidecar";
import { pluginFeatures } from "./dynamic_features";

let requestSequence = 0;

function normalizeItems(result: unknown): ListItem[] {
  const source = Array.isArray(result)
    ? result
    : result && typeof result === "object" && Array.isArray((result as { items?: unknown }).items)
      ? ((result as { items: unknown[] }).items)
      : [];
  const items: ListItem[] = [];
  for (const raw of source) {
    if (typeof raw === "string") {
      items.push({ title: raw, value: raw });
      continue;
    }
    if (!raw || typeof raw !== "object") continue;
    const record = raw as Record<string, unknown>;
    const title = record.title ?? record.name ?? record.label ?? record.text ?? record.value;
    if (title == null) continue;
    items.push({
      id: record.id == null ? undefined : String(record.id),
      title: String(title),
      name: record.name == null ? undefined : String(record.name),
      desc: record.desc == null ? (record.description == null ? undefined : String(record.description)) : String(record.desc),
      description: record.description == null ? undefined : String(record.description),
      value: record.value == null ? undefined : String(record.value),
      payload: record.payload,
      icon: record.icon == null ? undefined : String(record.icon),
    });
  }
  return items;
}

function fallbackItems(plugin: InstalledPlugin, query: string): ListItem[] {
  const normalized = query.trim().toLowerCase();
  const items: ListItem[] = [];
  for (const feature of pluginFeatures(plugin)) {
    for (const command of feature.cmds || []) {
      const label = typeof command === "string" ? command : command.label || "";
      if (!label) continue;
      if (normalized && !label.toLowerCase().includes(normalized) && !feature.code.toLowerCase().includes(normalized)) {
        continue;
      }
      items.push({
        id: feature.code,
        title: label,
        desc: feature.explain || pluginName(plugin),
        value: label,
        icon: pluginIcon(plugin),
      });
    }
  }
  return items.slice(0, 100);
}

export async function refreshList(query: string): Promise<void> {
  const pluginId = activePlugin();
  if (!pluginId) return;
  const plugin = findPlugin(pluginId);
  if (!plugin) return;
  const sequence = ++requestSequence;
  try {
    let result: ListItem[];
    if (pluginPreload(plugin)) {
      const response = await sidecarCall(pluginId, "list", [
        { query, text: query, code: activeCmd() },
      ]);
      result = normalizeItems(response);
    } else {
      result = fallbackItems(plugin, query);
    }
    if (sequence !== requestSequence) return;
    listItems.set(result);
    selectedListIndex.set(0);
    statusMessage.set("");
  } catch (error) {
    if (sequence !== requestSequence) return;
    listItems.set([]);
    statusMessage.set(error instanceof Error ? error.message : String(error));
  }
}

export async function executeListItem(index: number): Promise<void> {
  const pluginId = activePlugin();
  const item = listItems()[index];
  if (!pluginId || !item) return;
  const plugin = findPlugin(pluginId);
  if (!plugin) return;
  if (pluginPreload(plugin)) {
    try {
      const result = await sidecarCall(pluginId, "select", [
        item,
        { query: query(), text: query(), code: activeCmd() },
      ]);
      if (typeof result === "string" && result) {
        await Clipboard.writeText(result);
        mainWindow()?.hide();
        return;
      }
      if (result && typeof result === "object") {
        const record = result as { hide?: boolean; value?: unknown; copy?: unknown; text?: unknown };
        const value = record.copy ?? record.value ?? record.text;
        if (value != null && String(value).length > 0) {
          await Clipboard.writeText(String(value));
        }
        if (record.hide !== false) mainWindow()?.hide();
        return;
      }
    } catch (error) {
      statusMessage.set(error instanceof Error ? error.message : String(error));
      return;
    }
  }
  const value = item.value ?? item.title;
  if (value) {
    await Clipboard.writeText(String(value));
    mainWindow()?.hide();
  }
}
