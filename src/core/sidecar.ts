import { System } from "mewtools-native";
import { platform } from "os";
import { activePlugin, activePluginDir } from "./state";
import { findPlugin, pluginPreload } from "./plugin_loader";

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
  return {
    pluginId,
    version: String(systemInfo.appVersion || "0.1.0"),
    os: platform(),
    isDev: systemInfo.isDev === true,
    dark: false,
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
