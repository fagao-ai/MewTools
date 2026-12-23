import { colorScheme } from "nsh";
import { System } from "mewtools-native";
import { platform } from "os";
import { displays } from "nsh/desktop";
import { activePlugin, activePluginDir } from "./state";
import { findPlugin, pluginPreload } from "./plugin_loader";
import { getDynamicFeatures } from "./dynamic_features";
import { colors } from "./theme";

const PATH_NAMES = [
  "home",
  "appdata",
  "userdata",
  "temp",
  "desktop",
  "documents",
  "downloads",
  "pictures",
  "music",
  "videos",
  "logs",
  "data",
  "cache",
  "config",
  "plugins",
  "exe",
];

function preloadRuntimeInfo(pluginId: string): Record<string, unknown> {
  const paths: Record<string, string> = {};
  for (const name of PATH_NAMES) {
    try {
      const value = System.getPath(name);
      if (value) paths[name] = value;
    } catch {
      // Optional paths remain absent when the OS cannot provide them.
    }
  }
  const dataDir = paths.data || `${String(paths.home || "")}/.mewtools/data`;
  paths.pluginData = `${dataDir}/plugin-data/${pluginId}`;
  if (paths.plugins) paths.module = `${paths.plugins}/${pluginId}`;
  let clipboardFiles: unknown[] = [];
  try {
    const parsed = JSON.parse(System.clipboardFiles()) as unknown;
    if (Array.isArray(parsed)) clipboardFiles = parsed;
  } catch {
    clipboardFiles = [];
  }
  let systemInfo: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(System.systemInfo()) as unknown;
    if (parsed && typeof parsed === "object") systemInfo = parsed as Record<string, unknown>;
  } catch {
    systemInfo = {};
  }
  let storage: Record<string, unknown> = {};
  try {
    const snapshot = JSON.parse(System.pluginSnapshot(pluginId)) as { storage?: Record<string, unknown> };
    if (snapshot.storage && typeof snapshot.storage === "object") storage = snapshot.storage;
  } catch {
    storage = {};
  }
  let cursor: unknown = { x: 0, y: 0 };
  try {
    cursor = JSON.parse(System.cursorPosition());
  } catch {
    cursor = { x: 0, y: 0 };
  }
  let crypto: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(System.pluginCryptoSnapshot(pluginId)) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      crypto = parsed as Record<string, unknown>;
    }
  } catch {
    crypto = {};
  }
  let displayList: unknown[] = [];
  try {
    displayList = displays().map((display) => ({
      id: Number.parseInt(display.id, 16) & 0x7fffffff,
      bounds: {
        x: display.bounds.origin.x,
        y: display.bounds.origin.y,
        width: display.bounds.size.width,
        height: display.bounds.size.height,
      },
      workArea: {
        x: display.visibleBounds.origin.x,
        y: display.visibleBounds.origin.y,
        width: display.visibleBounds.size.width,
        height: display.visibleBounds.size.height,
      },
      visibleBounds: {
        x: display.visibleBounds.origin.x,
        y: display.visibleBounds.origin.y,
        width: display.visibleBounds.size.width,
        height: display.visibleBounds.size.height,
      },
      workAreaSize: {
        width: display.visibleBounds.size.width,
        height: display.visibleBounds.size.height,
      },
      size: { width: display.bounds.size.width, height: display.bounds.size.height },
      primary: display.primary,
      name: display.name,
      scaleFactor: display.scaleFactor,
      refreshRate: display.refreshRate ?? null,
    }));
  } catch {
    displayList = [];
  }
  return {
    pluginId,
    version: String(systemInfo.appVersion || "0.1.0"),
    os: platform(),
    isDev: systemInfo.isDev === true,
    dark: colorScheme() === "dark",
    primaryColor: colors.primary(),
    windowType: "main",
    nativeId: System.nativeId(),
    features: getDynamicFeatures(pluginId),
    displays: displayList,
    cursor,
    crypto,
    paths,
    appPath: System.appPath(),
    systemInfo,
    clipboardFiles,
    clipboardText: System.clipboardText(),
    storage,
  };
}

export function startSidecarIfNeeded(
  pluginId: string | null = activePlugin(),
  pluginDir: string | null = activePluginDir(),
): boolean {
  if (!pluginId || !pluginDir) return true;
  const plugin = findPlugin(pluginId);
  const preload = plugin ? pluginPreload(plugin) : undefined;
  if (!preload) return true;
  const runtimeInfo = preloadRuntimeInfo(pluginId);
  return System.sidecarStart(pluginId, pluginDir, preload, JSON.stringify(runtimeInfo));
}

export async function sidecarCall(
  pluginId: string,
  method: string,
  args: unknown[],
): Promise<unknown> {
  const plugin = findPlugin(pluginId);
  startSidecarIfNeeded(pluginId, plugin?.dir ?? activePluginDir());
  const raw = await System.sidecarCall(pluginId, method, JSON.stringify(args));
  const response = JSON.parse(raw) as {
    result?: unknown;
    error?: string;
  };
  if (response.error) throw new Error(response.error);
  return response.result ?? null;
}
