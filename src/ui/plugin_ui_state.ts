import { signal } from "nsh";
import { settingsTab } from "../core/settings_window";

export type InstalledPluginFilter = "all" | "running" | "updates";

export const installedPluginFilter = signal<InstalledPluginFilter>("all");
export const installedPluginQuery = signal("");
export const selectedInstalledPluginId = signal("");
export const installedBusyPluginId = signal("");
export const installedMessage = signal<{
  text: string;
  tone: "info" | "ok" | "error";
} | null>(null);

export const marketQuery = signal("");
export const marketCategoryKey = signal("");
export const marketSelectedPluginName = signal("");
export const marketBannerIndex = signal(0);

export function openInstalledPluginsRoot(): void {
  selectedInstalledPluginId.set("");
  settingsTab.set("plugins");
}

export function showInstalledPlugin(pluginId: string): void {
  selectedInstalledPluginId.set(pluginId);
  settingsTab.set("plugins");
}

export function openMarketRoot(): void {
  marketCategoryKey.set("");
  marketSelectedPluginName.set("");
  settingsTab.set("market");
}

export function showMarketPlugin(pluginName: string): void {
  marketCategoryKey.set("");
  marketSelectedPluginName.set(pluginName);
  settingsTab.set("market");
}

export function showMarketCategory(categoryKey: string): void {
  marketSelectedPluginName.set("");
  marketCategoryKey.set(categoryKey);
}
