import { AlertDialog } from "nsh/base";
import type { InstalledPlugin, MarketPlugin } from "../types";
import { activePlugin, plugins } from "../core/state";
import { hasMarketUpdate } from "../core/plugin_market";
import {
  importLocalPluginArchive,
  installMarketPlugin,
  marketNotice,
  updateAllMarketPlugins,
} from "../core/plugin_market";
import { launchPlugin } from "../core/plugin_admin";
import {
  normalizeSearchText,
  scoreDescriptionText,
  scoreSearchText,
} from "../core/pinyin";
import { pluginDisplayName } from "./PluginUi";
import {
  installedMessage,
  installedPluginFilter,
  installedPluginQuery,
  type InstalledPluginFilter,
} from "./plugin_ui_state";

export const INSTALLED_FILTERS: Array<{
  key: InstalledPluginFilter;
  label: string;
}> = [
  { key: "all", label: "全部" },
  { key: "running", label: "运行中" },
  { key: "updates", label: "更新" },
];

export function sortedInstalledPlugins(): InstalledPlugin[] {
  return [...plugins()].sort((left, right) =>
    pluginDisplayName(left).localeCompare(pluginDisplayName(right), "zh-CN"),
  );
}

export function filteredInstalledPlugins(): InstalledPlugin[] {
  const filter = installedPluginFilter();
  const normalized = normalizeSearchText(installedPluginQuery());
  let list = sortedInstalledPlugins();
  if (filter === "running") {
    list = list.filter((plugin) => activePlugin() === plugin.id);
  } else if (filter === "updates") {
    list = list.filter(hasMarketUpdate);
  }
  if (!normalized) return list;
  return list
    .map((plugin, order) => ({
      plugin,
      order,
      score: Math.max(
        scoreSearchText(pluginDisplayName(plugin), normalized) ?? -Infinity,
        scoreSearchText(plugin.id, normalized, { allowSubsequence: false }) ?? -Infinity,
        scoreDescriptionText(plugin.manifest.description || "", normalized) ?? -Infinity,
        scoreDescriptionText(plugin.manifest.author || "", normalized) ?? -Infinity,
      ),
    }))
    .filter((entry) => Number.isFinite(entry.score))
    .sort((left, right) => right.score - left.score || left.order - right.order)
    .map((entry) => entry.plugin);
}

export function countInstalledPlugins(filter: InstalledPluginFilter): number {
  if (filter === "running") {
    return plugins().filter((plugin) => activePlugin() === plugin.id).length;
  }
  if (filter === "updates") {
    return plugins().filter(hasMarketUpdate).length;
  }
  return plugins().length;
}

export function confirmDialog(options: {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
}): Promise<boolean> {
  return AlertDialog.show({
    title: options.title,
    description: options.description,
    actions: [
      { id: "cancel", label: "取消", role: "cancel" },
      {
        id: "confirm",
        label: options.confirmLabel,
        role: options.destructive ? "destructive" : "default",
      },
    ],
    closeOnEscape: true,
  }).then((result) => result.action === "confirm");
}

export async function importLocalPlugin(): Promise<void> {
  installedMessage.set(null);
  const result = await importLocalPluginArchive();
  if (result.cancelled) return;
  if (result.ok) {
    installedMessage.set({
      text: marketNotice()?.text || "插件已导入",
      tone: "ok",
    });
  } else {
    installedMessage.set({
      text: result.error || "插件导入失败",
      tone: "error",
    });
  }
}

export async function updateAllInstalledPlugins(): Promise<void> {
  const total = countInstalledPlugins("updates");
  if (total === 0) return;
  const confirmed = await confirmDialog({
    title: "全部更新插件",
    description: `检测到 ${total} 个可更新插件，是否立即全部更新？更新会覆盖插件文件并保留插件数据。`,
    confirmLabel: "全部更新",
  });
  if (!confirmed) return;
  installedMessage.set({ text: "正在更新插件…", tone: "info" });
  const result = await updateAllMarketPlugins();
  installedMessage.set({
    text:
      result.failed === 0
        ? `已更新 ${result.updated} 个插件`
        : `更新完成：成功 ${result.updated} 个，失败 ${result.failed} 个`,
    tone: result.failed === 0 ? "ok" : "error",
  });
}

export function openInstalledPlugin(plugin: InstalledPlugin): void {
  const result = launchPlugin(plugin.id);
  if (!result.ok) {
    installedMessage.set({
      text: result.error || "无法打开插件",
      tone: "error",
    });
  }
}

export function updateInstalledPlugin(
  plugin: InstalledPlugin,
  market: MarketPlugin,
): void {
  installedMessage.set(null);
  void installMarketPlugin(market).then((result) => {
    if (result.ok) {
      installedMessage.set({
        text: `已更新「${pluginDisplayName(plugin)}」`,
        tone: "ok",
      });
    } else if (!result.cancelled) {
      installedMessage.set({
        text: result.error || "插件更新失败",
        tone: "error",
      });
    }
  });
}
