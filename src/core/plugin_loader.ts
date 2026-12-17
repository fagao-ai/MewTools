import { homedir } from "os";
import { DocumentStore, System } from "mewtools-native";
import type { InstalledPlugin } from "../types";
import { plugins } from "./state";

export function dataDirectory(): string {
  if (process.dataDir) return process.dataDir;
  return `${homedir()}/.mewtools/data`;
}

export function initDataDirectory(): void {
  DocumentStore.init(dataDirectory());
}

export async function loadPlugins(): Promise<void> {
  initDataDirectory();
  const root = `${homedir()}/.mewtools/plugins`;
  System.setPluginRoot(root);
  System.installBundledPlugins(root);
  try {
    const list = JSON.parse(System.scanPlugins(root)) as InstalledPlugin[];
    plugins.set(list);
  } catch {
    plugins.set([]);
  }
}

export function findPlugin(id: string): InstalledPlugin | undefined {
  return plugins().find((plugin) => plugin.id === id);
}

export function pluginName(plugin: InstalledPlugin): string {
  return plugin.manifest.pluginName || plugin.manifest.name || plugin.id;
}

export function pluginMain(plugin: InstalledPlugin): string | undefined {
  return plugin.manifest.main;
}

export function pluginPreload(plugin: InstalledPlugin): string | undefined {
  const preload = plugin.manifest.preload?.trim();
  return preload ? preload : undefined;
}

export function isRemoteMain(main: string | undefined): boolean {
  const value = main?.trim();
  return !!value && /^[a-z][a-z0-9+.-]*:/i.test(value);
}

export function pluginWebviewSrc(plugin: InstalledPlugin): string | null {
  const rawMain = pluginMain(plugin)?.trim();
  if (!rawMain) return null;

  const suffixIndex = rawMain.search(/[?#]/);
  const pathPart = suffixIndex >= 0 ? rawMain.slice(0, suffixIndex) : rawMain;
  const suffix = suffixIndex >= 0 ? rawMain.slice(suffixIndex) : "";
  let relative = pathPart.replace(/^\.?\//, "").replace(/^\/+/, "");
  if (!relative || relative.endsWith("/")) relative += "index.html";
  const encodedPath = relative
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `mewtools-plugin://${encodeURIComponent(plugin.id)}/${encodedPath}${suffix}`;
}

