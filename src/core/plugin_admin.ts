import { System } from "mewtools-native";
import { Window } from "nsh/desktop";
import { activePlugin, mainWindow } from "./state";
import { closePlugin, openPlugin } from "./actions";
import {
  dataDirectory,
  findPlugin,
  loadPlugins,
  pluginsDirectory,
} from "./plugin_loader";
import { invalidateDynamicFeatures } from "./dynamic_features";
import { removePluginUsage } from "./usage";
import { isPluginEnabled, settings, updateSettings } from "./settings";

export function setPluginEnabled(pluginId: string, enabled: boolean): void {
  const disabled = new Set(settings().disabledPlugins);
  if (enabled) disabled.delete(pluginId);
  else disabled.add(pluginId);
  updateSettings({ disabledPlugins: [...disabled] });
  if (!enabled && activePlugin() === pluginId) closePlugin();
}

export function clearPluginData(pluginId: string): void {
  if (activePlugin() === pluginId) closePlugin(true);
  System.sidecarStop(pluginId);
  System.clearPluginData(pluginId);
  removePluginUsage(pluginId);
  invalidateDynamicFeatures(pluginId);
}

export async function uninstallPlugin(pluginId: string): Promise<void> {
  if (activePlugin() === pluginId) closePlugin(true);
  const autoImported = System.isImportedPlugin(pluginId);
  System.sidecarStop(pluginId);
  System.removePlugin(pluginId);
  System.clearPluginData(pluginId);
  removePluginUsage(pluginId);
  invalidateDynamicFeatures(pluginId);
  const uninstalled = new Set(settings().uninstalledPlugins);
  if (autoImported) uninstalled.add(pluginId);
  else uninstalled.delete(pluginId);
  const disabled = new Set(settings().disabledPlugins);
  disabled.delete(pluginId);
  updateSettings({
    uninstalledPlugins: [...uninstalled],
    disabledPlugins: [...disabled],
  });
  await loadPlugins();
}

export async function restoreUninstalledPlugins(): Promise<void> {
  updateSettings({ uninstalledPlugins: [] });
  await loadPlugins();
}

export async function reloadPlugins(): Promise<void> {
  await loadPlugins();
}

export function openPluginDirectory(pluginId: string): void {
  const plugin = findPlugin(pluginId);
  if (plugin) System.openPath(plugin.dir);
}

export function openPluginsRootDirectory(): void {
  System.openPath(pluginsDirectory());
}

export function launchPlugin(pluginId: string): { ok: boolean; error?: string } {
  const plugin = findPlugin(pluginId);
  if (!plugin) return { ok: false, error: "插件不存在" };
  if (!isPluginEnabled(pluginId)) return { ok: false, error: "插件已禁用，请先启用" };
  Window.get("settings")?.hide();
  openPlugin(pluginId);
  mainWindow()?.show();
  mainWindow()?.focus();
  return { ok: true };
}

export function stopPlugin(pluginId: string): void {
  if (activePlugin() === pluginId) closePlugin(true);
  else System.sidecarStop(pluginId);
}

export function openDataDirectory(): void {
  System.openPath(dataDirectory());
}
