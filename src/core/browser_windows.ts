import { Window, type WindowRef } from "nsh/desktop";
import { System } from "mewtools-native";
import type { BridgeMessage, InstalledPlugin } from "../types";
import { findPlugin, pluginRelativeUrl } from "./plugin_loader";

export interface PluginBrowserWindowOptions {
  [key: string]: unknown;
  width?: number;
  height?: number;
  x?: number;
  y?: number;
  title?: string;
  frame?: boolean;
  transparent?: boolean;
  resizable?: boolean;
  minimizable?: boolean;
  maximizable?: boolean;
  closable?: boolean;
  focusable?: boolean;
  alwaysOnTop?: boolean;
  skipTaskbar?: boolean;
  hasShadow?: boolean;
  show?: boolean;
  modal?: boolean;
  center?: boolean;
  backgroundColor?: string;
  titleBarStyle?: string;
}

export interface PluginBrowserWindowInit {
  id: string;
  numericId: number;
  pluginId: string;
  plugin: InstalledPlugin;
  parentWindowId: string;
  src: string;
  options: PluginBrowserWindowOptions;
}

export interface PluginBrowserWindowRecord extends PluginBrowserWindowInit {
  ref: WindowRef;
  ready: boolean;
  closed: boolean;
}

type BrowserWindowRenderer = (init: PluginBrowserWindowInit) => WindowRef;

let renderer: BrowserWindowRenderer | null = null;
const windows = new Map<string, PluginBrowserWindowRecord>();
const numericWindows = new Map<string, Map<number, string>>();

export function setPluginBrowserWindowRenderer(next: BrowserWindowRenderer): void {
  renderer = next;
}

export function postToPluginWindow(
  pluginId: string,
  windowId: string,
  message: BridgeMessage,
): void {
  System.postToWindow(pluginId, windowId, JSON.stringify(message));
}

function numericIdOf(pluginId: string, windowId: string): number {
  const record = windows.get(windowId);
  return record && record.pluginId === pluginId ? record.numericId : 1;
}

function postWindowState(
  record: PluginBrowserWindowRecord,
  state: Record<string, unknown>,
): void {
  postToPluginWindow(record.pluginId, record.parentWindowId, {
    method: "__browserWindowState",
    payload: { windowId: record.id, state },
  });
}

function finalizeWindow(record: PluginBrowserWindowRecord): void {
  if (record.closed) return;
  record.closed = true;
  windows.delete(record.id);
  const numeric = numericWindows.get(record.pluginId);
  if (numeric) {
    if (numeric.get(record.numericId) === record.id) numeric.delete(record.numericId);
    if (numeric.size === 0) numericWindows.delete(record.pluginId);
  }
  System.unregisterPluginWindow(record.pluginId, record.id);
  postToPluginWindow(record.pluginId, record.parentWindowId, {
    method: "__browserWindowClosed",
    payload: { windowId: record.id },
  });
}

function reportCreateError(
  pluginId: string,
  parentWindowId: string,
  windowId: string,
  error: string,
): void {
  postToPluginWindow(pluginId, parentWindowId, {
    method: "__browserWindowError",
    payload: { windowId, error },
  });
}

export function createPluginBrowserWindow(
  pluginId: string,
  parentWindowId: string,
  payload: unknown,
): boolean {
  const data =
    payload && typeof payload === "object"
      ? (payload as {
          windowId?: unknown;
          webContentsId?: unknown;
          url?: unknown;
          options?: unknown;
        })
      : {};
  const windowId = String(data.windowId || "");
  if (!windowId) return false;
  const plugin = findPlugin(pluginId);
  if (!plugin) {
    reportCreateError(pluginId, parentWindowId, windowId, "插件不存在");
    return false;
  }
  if (windows.has(windowId)) {
    reportCreateError(pluginId, parentWindowId, windowId, "窗口已存在");
    return false;
  }
  const src = pluginRelativeUrl(plugin, String(data.url || ""));
  if (!src) {
    reportCreateError(pluginId, parentWindowId, windowId, "createBrowserWindow 仅支持插件内本地页面");
    return false;
  }
  if (!renderer) {
    reportCreateError(pluginId, parentWindowId, windowId, "窗口渲染器未初始化");
    return false;
  }
  const numericId = Number.isFinite(Number(data.webContentsId))
    ? Number(data.webContentsId)
    : 2;
  const options =
    data.options && typeof data.options === "object"
      ? (data.options as PluginBrowserWindowOptions)
      : {};
  const init: PluginBrowserWindowInit = {
    id: windowId,
    numericId,
    pluginId,
    plugin,
    parentWindowId,
    src,
    options,
  };
  let ref: WindowRef;
  try {
    ref = renderer(init);
  } catch (error) {
    reportCreateError(
      pluginId,
      parentWindowId,
      windowId,
      error instanceof Error ? error.message : String(error),
    );
    return false;
  }
  const record: PluginBrowserWindowRecord = {
    ...init,
    ref,
    ready: false,
    closed: false,
  };
  windows.set(windowId, record);
  let numeric = numericWindows.get(pluginId);
  if (!numeric) {
    numeric = new Map();
    numericWindows.set(pluginId, numeric);
  }
  numeric.set(numericId, windowId);
  System.registerPluginWindow(pluginId, windowId);
  ref.on("close", () => finalizeWindow(record));
  ref.on("focusChange", (event) => postWindowState(record, { focused: event.focused }));
  ref.on("modeChange", (event) =>
    postWindowState(record, {
      maximized: event.mode === "maximized",
      fullscreen: event.mode === "fullScreen",
      minimized: event.minimized,
    }),
  );
  ref.on("boundsChange", (event) =>
    postWindowState(record, {
      bounds: {
        x: event.bounds.origin.x,
        y: event.bounds.origin.y,
        width: event.bounds.size.width,
        height: event.bounds.size.height,
      },
    }),
  );
  if (options.show === false) ref.hide();
  return true;
}

export function handleBrowserWindowLoaded(windowId: string): void {
  const record = windows.get(windowId);
  if (!record || record.closed || record.ready) return;
  record.ready = true;
  postToPluginWindow(record.pluginId, record.parentWindowId, {
    method: "__browserWindowReady",
    payload: { windowId: record.id, webContentsId: record.numericId },
  });
}

export function applyBrowserWindowCall(
  pluginId: string,
  windowId: string,
  method: string,
  args: unknown[],
): boolean {
  const record = windows.get(windowId);
  if (!record || record.closed || record.pluginId !== pluginId) return false;
  const ref = record.ref;
  const number = (value: unknown): number | undefined => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  };
  switch (method) {
    case "close":
    case "destroy":
      ref.close();
      finalizeWindow(record);
      return true;
    case "show":
    case "showInactive":
      ref.show();
      return true;
    case "hide":
      ref.hide();
      return true;
    case "focus":
      ref.focus();
      return true;
    case "blur":
      Window.get("main")?.focus();
      return true;
    case "minimize":
      ref.minimize();
      return true;
    case "restore":
      ref.restore();
      return true;
    case "maximize":
      ref.setMode("maximized");
      return true;
    case "unmaximize":
      ref.setMode("normal");
      return true;
    case "setFullScreen":
      ref.setMode(args[0] ? "fullScreen" : "normal");
      return true;
    case "center":
      ref.center();
      return true;
    case "setBounds": {
      const bounds = args[0] && typeof args[0] === "object"
        ? (args[0] as Record<string, unknown>)
        : {};
      const update: {
        origin?: { x?: number; y?: number };
        size?: { width?: number; height?: number };
        animated?: boolean;
      } = {};
      const x = number(bounds.x);
      const y = number(bounds.y);
      const width = number(bounds.width);
      const height = number(bounds.height);
      if (x !== undefined || y !== undefined) {
        update.origin = {
          ...(x !== undefined ? { x } : {}),
          ...(y !== undefined ? { y } : {}),
        };
      }
      if (width !== undefined || height !== undefined) {
        update.size = {
          ...(width !== undefined ? { width } : {}),
          ...(height !== undefined ? { height } : {}),
        };
      }
      ref.setBounds(update);
      return true;
    }
    case "setSize":
    case "setContentSize": {
      const width = number(args[0]);
      const height = number(args[1]);
      if (width !== undefined && height !== undefined) {
        ref.setBounds({ size: { width, height } });
      }
      return true;
    }
    case "setPosition": {
      const x = number(args[0]);
      const y = number(args[1]);
      if (x !== undefined && y !== undefined) {
        ref.setBounds({ origin: { x, y } });
      }
      return true;
    }
    case "setTitle":
      ref.set({ title: String(args[0] ?? "") });
      return true;
    case "setAlwaysOnTop":
      ref.set({ level: args[0] ? "floating" : "normal" });
      return true;
    case "setResizable":
      ref.set({ resizable: args[0] !== false });
      return true;
    case "setMovable":
      ref.set({ movable: args[0] !== false });
      return true;
    case "setMinimizable":
      ref.set({ minimizable: args[0] !== false });
      return true;
    case "setMaximizable":
      ref.set({ maximizable: args[0] !== false });
      return true;
    case "setClosable":
      ref.set({ closable: args[0] !== false });
      return true;
    case "setFocusable":
      ref.set({ focusable: args[0] !== false });
      return true;
    case "setSkipTaskbar":
      ref.set({ taskbar: args[0] !== true });
      return true;
    case "setHasShadow":
      ref.set({ shadow: args[0] !== false });
      return true;
    case "setMinimumSize": {
      const width = number(args[0]);
      const height = number(args[1]);
      if (width !== undefined && height !== undefined) {
        ref.set({ minSize: { width, height } });
      }
      return true;
    }
    case "setMaximumSize": {
      const width = number(args[0]);
      const height = number(args[1]);
      if (width !== undefined && height !== undefined) {
        ref.set({ maxSize: { width, height } });
      }
      return true;
    }
    default:
      return true;
  }
}

export function browserWindowIdsForPlugin(pluginId: string): string[] {
  const ids: string[] = [];
  for (const record of windows.values()) {
    if (record.pluginId === pluginId && !record.closed) ids.push(record.id);
  }
  return ids;
}

export function closeBrowserWindowsForPlugin(pluginId: string): void {
  for (const record of [...windows.values()]) {
    if (record.pluginId !== pluginId) continue;
    record.ref.close();
    finalizeWindow(record);
  }
}

export function sendToParentFromWindow(
  pluginId: string,
  senderWindowId: string,
  channel: unknown,
  args: unknown,
): boolean {
  const sender = windows.get(senderWindowId);
  if (!sender || sender.pluginId !== pluginId || sender.closed) return false;
  postToPluginWindow(pluginId, sender.parentWindowId, {
    method: "__ipcMessage",
    payload: {
      channel: String(channel ?? ""),
      args: Array.isArray(args) ? args : [],
      senderId: sender.numericId,
    },
  });
  return true;
}

export function forwardIpcToWindow(
  pluginId: string,
  senderWindowId: string,
  targetWindowId: string,
  channel: unknown,
  args: unknown,
): boolean {
  if (!targetWindowId) return false;
  const target = windows.get(targetWindowId);
  if (target && (target.pluginId !== pluginId || target.closed)) return false;
  postToPluginWindow(pluginId, targetWindowId, {
    method: "__ipcMessage",
    payload: {
      channel: String(channel ?? ""),
      args: Array.isArray(args) ? args : [],
      senderId: numericIdOf(pluginId, senderWindowId),
    },
  });
  return true;
}

export function sendToWindowByNumericId(
  pluginId: string,
  senderWindowId: string,
  targetNumericId: number,
  channel: unknown,
  args: unknown,
): boolean {
  if (targetNumericId === 1) {
    return forwardIpcToWindow(pluginId, senderWindowId, "main", channel, args);
  }
  const targetWindowId = numericWindows.get(pluginId)?.get(targetNumericId);
  if (!targetWindowId) return false;
  return forwardIpcToWindow(pluginId, senderWindowId, targetWindowId, channel, args);
}
