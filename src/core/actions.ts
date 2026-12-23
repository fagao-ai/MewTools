import { Clipboard } from "nsh";
import type { PendingEnterExtra, SearchItem } from "../types";
import {
  items,
  activeCmd,
  activeCmdType,
  activePlugin,
  activePluginDir,
  mainWindow,
  launcherMode,
  listItems,
  pendingExtra,
  pendingPayload,
  pluginHeight,
  query,
  selectedListIndex,
  statusMessage,
  subInput,
  subInputPlaceholder,
  subInputVisible,
} from "./state";
import { findPlugin, isRemoteMain, pluginMain } from "./plugin_loader";
import { notifyPluginOut, resetBridgeState, notifySubInput } from "./bridge";
import { System as NativeSystem } from "mewtools-native";
import { focusSearchInput, requestSearchFocus } from "./input";
import { refreshList } from "./list";
import { recordUsage } from "./usage";
import { invalidateDynamicFeatures } from "./dynamic_features";
import { closeBrowserWindowsForPlugin } from "./browser_windows";
import { isPluginEnabled } from "./settings";
import { openSettingsWindow } from "./settings_window";
import { selectMainPushItem } from "./main_push";

export function executeItem(index: number): void {
  const item = itemsAt(index);
  if (!item) return;
  if (item.type === "setting") {
    mainWindow()?.hide();
    openSettingsWindow(
      item.value === "plugins" ? "plugins" : item.value === "market" ? "market" : "general",
    );
    return;
  }
  if (item.type === "mainpush" && item.mainPush && item.pluginId) {
    void (async () => {
      const shouldEnter = await selectMainPushItem(item);
      if (!shouldEnter || !item.pluginId || !item.mainPush) return;
      openPlugin(
        item.pluginId,
        item.mainPush.featureCode,
        item.mainPush.action.payload,
        item.mainPush.featureType,
        {
          option: item.mainPush.option,
          inputState: item.mainPush.action.inputState,
        },
      );
    })();
    return;
  }
  recordUsage(item, query());
  if (item.type === "plugin" && item.pluginId) {
    openPlugin(item.pluginId, undefined);
  } else if (item.type === "command" && item.pluginId && item.cmd) {
    openPlugin(item.pluginId, item.cmd, item.payload, item.cmdType);
  } else if (item.type === "clipboard") {
    void Clipboard.writeText(item.name);
    mainWindow()?.hide();
  } else if (item.type === "calculator" && item.value !== undefined) {
    void Clipboard.writeText(item.value);
    mainWindow()?.hide();
  } else if (item.type === "app" && item.path) {
    if (item.exec) NativeSystem.launchCommand(item.exec);
    else NativeSystem.openPath(item.path);
    mainWindow()?.hide();
  }
}

function itemsAt(index: number): SearchItem | undefined {
  return items()[index];
}

export function openPlugin(
  pluginId: string,
  cmd?: string,
  payload?: unknown,
  cmdType?: string,
  extra?: PendingEnterExtra,
): void {
  const plugin = findPlugin(pluginId);
  if (!plugin) {
    statusMessage.set("插件不存在");
    return;
  }
  if (!isPluginEnabled(pluginId)) {
    statusMessage.set("插件已禁用");
    return;
  }
  const previousPlugin = activePlugin();
  if (previousPlugin && previousPlugin !== pluginId) {
    closeBrowserWindowsForPlugin(previousPlugin);
  }
  invalidateDynamicFeatures(pluginId);
  const main = pluginMain(plugin)?.trim();
  if (isRemoteMain(main)) {
    statusMessage.set("已拦截远程插件入口");
    return;
  }
  statusMessage.set("");
  NativeSystem.resetPluginEvents(pluginId);
  activePlugin.set(pluginId);
  activePluginDir.set(plugin.dir);
  activeCmd.set(cmd ?? null);
  activeCmdType.set(cmdType ?? null);
  pendingPayload.set(payload ?? null);
  pendingExtra.set(extra ?? null);
  query.set("");
  subInput.set("");
  subInputPlaceholder.set("");
  subInputVisible.set(false);
  pluginHeight.set(480);
  listItems.set([]);
  selectedListIndex.set(0);
  resetBridgeState();
  if (main) {
    launcherMode.set("webview");
  } else {
    launcherMode.set("list");
    void refreshList("");
  }
  requestSearchFocus();
}

export function closePlugin(isKill = false): void {
  const pluginId = activePlugin();
  if (pluginId) closeBrowserWindowsForPlugin(pluginId);
  if (pluginId) invalidateDynamicFeatures(pluginId);
  if (isKill && pluginId) NativeSystem.sidecarStop(pluginId);
  notifyPluginOut({ isKill });
  launcherMode.set("launcher");
  activePlugin.set(null);
  activePluginDir.set(null);
  activeCmd.set(null);
  activeCmdType.set(null);
  pendingPayload.set(null);
  pendingExtra.set(null);
  listItems.set([]);
  selectedListIndex.set(0);
  subInput.set("");
  subInputPlaceholder.set("");
  subInputVisible.set(false);
  query.set("");
  resetBridgeState();
  requestSearchFocus();
}

export function handleEscape(): void {
  if (launcherMode() === "launcher") {
    mainWindow()?.hide();
    return;
  }
  if (subInput()) {
    subInput.set("");
    notifySubInput("");
    focusSearchInput();
    return;
  }
  closePlugin();
}

