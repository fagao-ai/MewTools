import { homedir } from "os";
import { DocumentStore, System } from "mewtools-native";
import type { InstalledPlugin } from "../types";
import { plugins } from "./state";
import { loadSettings, settings } from "./settings";

const iconCache = new Map<string, string | undefined>();

export function dataDirectory(): string {
  if (process.dataDir) return process.dataDir;
  return `${homedir()}/.mewtools/data`;
}

export function initDataDirectory(): void {
  DocumentStore.init(dataDirectory());
}

export function pluginsDirectory(): string {
  return `${homedir()}/.mewtools/plugins`;
}

export async function loadPlugins(): Promise<void> {
  initDataDirectory();
  loadSettings();
  iconCache.clear();
  const root = pluginsDirectory();
  const ignored = JSON.stringify(settings().uninstalledPlugins);
  System.setPluginRoot(root);
  System.installBundledPlugins(root, ignored);
  try {
    System.importZtoolsPlugins(`${homedir()}/.ztools/plugins`, root, ignored);
    System.importZtoolsPlugins(root, root, ignored);
  } catch {
    // Import failures should not block already installed plugins.
  }
  try {
    const uninstalled = new Set(settings().uninstalledPlugins);
    const list = JSON.parse(System.scanPlugins(root)) as InstalledPlugin[];
    plugins.set(list.filter((plugin) => !uninstalled.has(plugin.id)));
  } catch {
    plugins.set([]);
  }
}

export function findPlugin(id: string): InstalledPlugin | undefined {
  return plugins().find((plugin) => plugin.id === id);
}

export function pluginName(plugin: InstalledPlugin): string {
  return (
    plugin.manifest.pluginName ||
    plugin.manifest.title ||
    plugin.manifest.name ||
    plugin.id
  );
}

export function pluginMain(plugin: InstalledPlugin): string | undefined {
  return plugin.manifest.main;
}

export function pluginPreload(plugin: InstalledPlugin): string | undefined {
  const preload = plugin.manifest.preload?.trim();
  return preload ? preload : undefined;
}

export function pluginIcon(plugin: InstalledPlugin): string | undefined {
  if (iconCache.has(plugin.id)) return iconCache.get(plugin.id);
  let value: string | undefined;
  try {
    const logo = plugin.manifest.logo?.trim() || "logo.png";
    const url = System.pluginAssetDataUrl(plugin.id, logo);
    value = url || undefined;
  } catch {
    value = undefined;
  }
  iconCache.set(plugin.id, value);
  return value;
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
  const url = System.pluginUrl(plugin.id, `${encodedPath}${suffix}`);
  return url || null;
}

export function pluginRelativeUrl(plugin: InstalledPlugin, rawUrl: string): string | null {
  const value = rawUrl.trim();
  if (!value) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return null;
  const suffixIndex = value.search(/[?#]/);
  const pathPart = suffixIndex >= 0 ? value.slice(0, suffixIndex) : value;
  const suffix = suffixIndex >= 0 ? value.slice(suffixIndex) : "";
  let relative = pathPart.replace(/^\.?\//, "").replace(/^\/+/, "");
  if (!relative || relative.endsWith("/")) relative += "index.html";
  const encodedPath = relative
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return System.pluginUrl(plugin.id, `${encodedPath}${suffix}`) || null;
}

