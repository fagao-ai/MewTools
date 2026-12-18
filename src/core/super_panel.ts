import { signal } from "nsh";
import { displays, Window, type WindowRef } from "nsh/desktop";
import { System } from "mewtools-native";
import { platform } from "os";
import type {
  ClipboardFile,
  InstalledPlugin,
  PluginCommandOption,
  PluginFeature,
  SearchItem,
  SuperPanelContext,
} from "../types";
import { mainWindow, plugins } from "./state";
import { pluginFeatures } from "./dynamic_features";
import { isPluginEnabled } from "./settings";
import { pluginIcon, pluginName } from "./plugin_loader";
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
import { openPlugin } from "./actions";

export const SUPER_PANEL_WIDTH = 420;
export const SUPER_PANEL_HEIGHT = 400;
const SUPER_PANEL_LIMIT = 50;
const COPY_WAIT_MS = 90;

const EMPTY_CONTEXT: SuperPanelContext = {
  text: "",
  files: [],
  image: null,
  windowInfo: null,
  source: "none",
};

const CONTEXT_COMMAND_TYPES = new Set(["over", "regex", "files", "img", "window"]);

const TYPE_PRIORITY: Record<string, number> = {
  files: 500,
  img: 450,
  regex: 400,
  over: 350,
  window: 300,
  text: 0,
};

export const superPanelContext = signal<SuperPanelContext>(EMPTY_CONTEXT);
export const superPanelQuery = signal("");
export const superPanelItems = signal<SearchItem[]>([]);
export const superPanelSelectedIndex = signal(0);

let renderer: (() => WindowRef) | null = null;
let opening = false;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function setSuperPanelWindowRenderer(next: () => WindowRef): void {
  renderer = next;
}

function clipboardFilesSnapshot(): ClipboardFile[] {
  try {
    const parsed = JSON.parse(System.clipboardFiles()) as unknown;
    return Array.isArray(parsed) ? (parsed as ClipboardFile[]) : [];
  } catch {
    return [];
  }
}

function clipboardImageSnapshot(): string {
  try {
    return System.clipboardImage() || "";
  } catch {
    return "";
  }
}

function sameFiles(left: ClipboardFile[], right: ClipboardFile[]): boolean {
  if (left.length !== right.length) return false;
  return left.every((file, index) => {
    const other = right[index];
    return (
      file.path === other.path &&
      file.isDirectory === other.isDirectory &&
      file.isFile === other.isFile
    );
  });
}

function fallbackContext(
  windowInfo: SuperPanelContext["windowInfo"],
  files: ClipboardFile[],
  text: string,
  image: string,
): SuperPanelContext {
  if (files.length > 0) {
    return { text: "", files, image: null, windowInfo, source: "files" };
  }
  if (image) {
    return { text: "", files: [], image, windowInfo, source: "image" };
  }
  if (text) {
    return { text, files: [], image: null, windowInfo, source: "clipboard" };
  }
  return {
    text: "",
    files: [],
    image: null,
    windowInfo,
    source: windowInfo ? "window" : "none",
  };
}

async function captureSuperPanelContext(): Promise<SuperPanelContext> {
  const windowInfo = activeWindowInfo(true);
  const beforeFiles = clipboardFilesSnapshot();
  const beforeText = System.clipboardText() || "";
  const beforeImage =
    beforeFiles.length === 0 && !beforeText ? clipboardImageSnapshot() : "";
  try {
    System.simulateKeyboardTap(platform() === "macos" ? "cmd+c" : "ctrl+c");
    await delay(COPY_WAIT_MS);
    const afterFiles = clipboardFilesSnapshot();
    const afterText = System.clipboardText() || "";
    const afterImage =
      afterFiles.length === 0 && !afterText ? clipboardImageSnapshot() : "";
    if (afterFiles.length > 0 && !sameFiles(beforeFiles, afterFiles)) {
      return { text: "", files: afterFiles, image: null, windowInfo, source: "files" };
    }
    if (afterImage && afterImage !== beforeImage) {
      return { text: "", files: [], image: afterImage, windowInfo, source: "image" };
    }
    if (afterText && afterText !== beforeText) {
      return { text: afterText, files: [], image: null, windowInfo, source: "selection" };
    }
  } catch {
    // Simulated copy needs accessibility; fall back to the current clipboard context.
  }
  return fallbackContext(windowInfo, beforeFiles, beforeText, beforeImage);
}

export function matchSuperPanelCommand(
  feature: PluginFeature,
  raw: string | PluginCommandOption,
  context: SuperPanelContext,
): { type: string; payload: unknown } | null {
  const type = commandType(feature, raw);
  if (!CONTEXT_COMMAND_TYPES.has(type)) return null;
  if ((type === "over" || type === "regex") && (context.files.length > 0 || context.image)) {
    return null;
  }
  const option: PluginCommandOption = typeof raw === "string" ? { label: raw } : raw;
  if (type === "over") {
    if (!context.text || !matchesOverCommand(context.text, option)) return null;
    return { type, payload: context.text };
  }
  if (type === "regex") {
    if (typeof raw === "string" || !context.text || !matchesRegexCommand(context.text, raw)) {
      return null;
    }
    return { type, payload: context.text };
  }
  if (type === "files") {
    if (context.files.length === 0 || !matchesFilesCommand(context.files, option)) return null;
    return {
      type,
      payload: context.files.map((file) => ({
        path: file.path,
        name: file.name,
        isDirectory: file.isDirectory,
        isFile: file.isFile ?? !file.isDirectory,
      })),
    };
  }
  if (type === "img") {
    if (!context.image) return null;
    return { type, payload: context.image };
  }
  if (type === "window") {
    if (!context.windowInfo || !matchesWindowCommand(context.windowInfo, option)) return null;
    return { type, payload: context.windowInfo };
  }
  return null;
}

interface RankedSuperItem {
  item: SearchItem;
  score: number;
  priority: number;
  order: number;
}

export interface SuperPanelBuildOptions {
  plugins?: InstalledPlugin[];
  isEnabled?: (pluginId: string) => boolean;
  features?: (plugin: InstalledPlugin) => PluginFeature[];
}

function textCommandPayload(context: SuperPanelContext, queryText: string): string {
  return context.text || queryText.trim();
}

export function buildSuperPanelItems(
  context: SuperPanelContext,
  queryText: string,
  options: SuperPanelBuildOptions = {},
): SearchItem[] {
  const normalized = normalizeSearchText(queryText);
  const sourcePlugins = options.plugins ?? plugins();
  const enabled = options.isEnabled ?? isPluginEnabled;
  const featuresFor = options.features ?? pluginFeatures;
  const ranked: RankedSuperItem[] = [];
  const seen = new Set<string>();
  let order = 0;

  for (const plugin of sourcePlugins) {
    if (!enabled(plugin.id)) continue;
    const title = pluginName(plugin);
    const icon = pluginIcon(plugin);
    for (const feature of featuresFor(plugin)) {
      let contextMatch: {
        index: number;
        type: string;
        payload: unknown;
        label: string;
      } | null = null;
      let textMatch: {
        index: number;
        type: string;
        payload: unknown;
        label: string;
      } | null = null;
      for (const [index, raw] of (feature.cmds || []).entries()) {
        if (typeof raw !== "string" && (!raw || typeof raw !== "object")) continue;
        const type = commandType(feature, raw);
        const label = commandLabel(raw);
        if (CONTEXT_COMMAND_TYPES.has(type)) {
          const matched = matchSuperPanelCommand(feature, raw, context);
          if (matched && !contextMatch) {
            contextMatch = {
              index,
              type: matched.type,
              payload: matched.payload,
              label,
            };
          }
        } else if (type === "text" && normalized && !textMatch) {
          textMatch = {
            index,
            type: "text",
            payload: textCommandPayload(context, queryText),
            label,
          };
        }
      }
      const candidate = contextMatch || (normalized ? textMatch : null);
      if (!candidate) continue;
      const name = candidate.label || feature.explain || title;
      const desc = feature.explain || title;

      let score = 0;
      if (normalized) {
        score = Math.max(
          scoreSearchText(name, normalized) ?? -Infinity,
          scoreSearchText(desc, normalized) ?? -Infinity,
          scoreSearchText(title, normalized) ?? -Infinity,
          scoreSearchText(feature.code, normalized) ?? -Infinity,
        );
        if (!Number.isFinite(score)) continue;
      }

      const dedupeKey = `${plugin.id}:${feature.code}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      ranked.push({
        item: {
          id: `super:${plugin.id}:${feature.code}:${candidate.index}:${candidate.type}`,
          name,
          desc,
          type: "command",
          pluginId: plugin.id,
          cmd: feature.code,
          cmdType: candidate.type,
          payload: candidate.payload,
          icon,
        },
        score,
        priority: TYPE_PRIORITY[candidate.type] ?? 0,
        order: order++,
      });
    }
  }

  ranked.sort((left, right) => {
    if (normalized && right.score !== left.score) return right.score - left.score;
    if (right.priority !== left.priority) return right.priority - left.priority;
    return left.order - right.order;
  });
  return ranked.slice(0, SUPER_PANEL_LIMIT).map((entry) => entry.item);
}

export function refreshSuperPanelItems(): SearchItem[] {
  const items = buildSuperPanelItems(superPanelContext(), superPanelQuery());
  superPanelItems.set(items);
  superPanelSelectedIndex.set(0);
  return items;
}

export function superPanelPosition(): { x: number; y: number } {
  let cursor = { x: 0, y: 0 };
  try {
    const parsed = JSON.parse(System.cursorPosition()) as { x?: number; y?: number };
    cursor = { x: Number(parsed.x) || 0, y: Number(parsed.y) || 0 };
  } catch {
    cursor = { x: 0, y: 0 };
  }
  const list = displays();
  const display =
    list.find((item) => {
      const bounds = item.bounds;
      return (
        cursor.x >= bounds.origin.x &&
        cursor.x <= bounds.origin.x + bounds.size.width &&
        cursor.y >= bounds.origin.y &&
        cursor.y <= bounds.origin.y + bounds.size.height
      );
    }) ||
    list.find((item) => item.primary) ||
    list[0];
  const available = display?.visibleBounds;
  if (!available) {
    return {
      x: Math.max(0, Math.round(cursor.x + 8)),
      y: Math.max(0, Math.round(cursor.y + 12)),
    };
  }
  let x = cursor.x + 8;
  let y = cursor.y + 12;
  const maxX = available.origin.x + available.size.width - SUPER_PANEL_WIDTH - 8;
  const maxY = available.origin.y + available.size.height - SUPER_PANEL_HEIGHT - 8;
  if (x > maxX) x = maxX;
  if (y > maxY) y = maxY;
  x = Math.max(available.origin.x + 8, x);
  y = Math.max(available.origin.y + 8, y);
  return { x: Math.round(x), y: Math.round(y) };
}

export async function openSuperPanel(): Promise<void> {
  if (opening) return;
  opening = true;
  try {
    const existing = Window.get("super-panel");
    if (existing) {
      existing.close();
      await delay(30);
    }
    const launcher = mainWindow();
    if (launcher?.state()?.visible) {
      launcher.hide();
      await delay(80);
    }
    const context = await captureSuperPanelContext();
    superPanelContext.set(context);
    superPanelQuery.set("");
    refreshSuperPanelItems();
    if (!renderer) return;
    const ref = renderer();
    ref.setBounds({ origin: superPanelPosition() });
    ref.show();
    ref.focus();
  } finally {
    opening = false;
  }
}

export function closeSuperPanel(): void {
  Window.get("super-panel")?.close();
}

export function executeSuperPanelItem(item: SearchItem): void {
  if (!item.pluginId || !item.cmd) {
    closeSuperPanel();
    return;
  }
  mainWindow()?.show();
  mainWindow()?.focus();
  openPlugin(item.pluginId, item.cmd, item.payload, item.cmdType, { from: "panel" });
  closeSuperPanel();
}

export function moveSuperPanelSelection(delta: number): void {
  const count = superPanelItems().length;
  if (count === 0) return;
  const current = Math.min(superPanelSelectedIndex(), count - 1);
  superPanelSelectedIndex.set((current + delta + count) % count);
}

export function selectSuperPanelIndex(index: number): void {
  if (index < 0 || index >= superPanelItems().length) return;
  superPanelSelectedIndex.set(index);
}

export function executeSelectedSuperPanelItem(): void {
  const item = superPanelItems()[superPanelSelectedIndex()];
  if (item) executeSuperPanelItem(item);
}

export function superPanelSourceLabel(context: SuperPanelContext): string {
  if (context.files.length > 0) return "文件";
  if (context.image) return "图片";
  if (context.source === "selection") return "选中文本";
  if (context.source === "clipboard") return "剪贴板";
  if (context.source === "window") return "当前窗口";
  return "无上下文";
}

export function superPanelContextLabel(context: SuperPanelContext): string {
  const preview = (value: string, limit = 68): string => {
    const compact = value.replace(/\s+/g, " ").trim();
    return compact.length > limit ? `${compact.slice(0, limit)}…` : compact;
  };
  if (context.files.length > 0) return `${context.files.length} 个剪贴板文件`;
  if (context.image) return "剪贴板图片";
  if (context.source === "selection") return `选中文本：${preview(context.text)}`;
  if (context.source === "clipboard") return `剪贴板文本：${preview(context.text)}`;
  if (context.source === "window") {
    const app = context.windowInfo?.app || "未知窗口";
    const title = context.windowInfo?.title ? ` · ${preview(context.windowInfo.title, 36)}` : "";
    return `当前窗口：${app}${title}`;
  }
  return "未获取到选中内容或剪贴板内容";
}
