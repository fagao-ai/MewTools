import { colorScheme, Notifications } from "nsh";
import { platform } from "os";
import { DocumentStore, System } from "mewtools-native";
import type { BridgeMessage } from "../types";
import {
  activeCmd,
  activePlugin,
  mainWindow,
  pluginHeight,
  subInput,
  subInputPlaceholder,
  subInputVisible,
} from "./state";
import { closePlugin, handleEscape } from "./actions";
import { findPlugin, pluginName, pluginPreload } from "./plugin_loader";
import { sidecarCall, startSidecarIfNeeded } from "./sidecar";
import { requestSearchFocus } from "./input";

const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
let lastNotifiedSubInput = "";

export function resetBridgeState(): void {
  lastNotifiedSubInput = "";
  pending.clear();
}

export function postToPlugin(message: BridgeMessage): void {
  System.postToWebview(JSON.stringify(message));
}

function documentNamespace(pluginId: string): string {
  return `plugin/${pluginId}/doc`;
}

function storageNamespace(pluginId: string): string {
  return `plugin/${pluginId}/storage`;
}

function asString(args: unknown[] | undefined, index: number): string {
  return String(args?.[index] ?? "");
}

async function invokePreload(pluginId: string, method: string, args: unknown[]): Promise<unknown> {
  const plugin = findPlugin(pluginId);
  if (!plugin || !pluginPreload(plugin)) throw new Error("当前插件没有 preload 脚本");
  startSidecarIfNeeded(pluginId, plugin.dir);
  return sidecarCall(pluginId, method, args);
}

export async function handleRpc(data: string): Promise<void> {
  let message: BridgeMessage;
  try {
    message = JSON.parse(data) as BridgeMessage;
  } catch {
    return;
  }
  if (message.id != null && message.method == null) {
    const callback = pending.get(message.id);
    if (!callback) return;
    pending.delete(message.id);
    if (message.error) callback.reject(new Error(message.error));
    else callback.resolve(message.result);
    return;
  }

  const pluginId = activePlugin();
  if (!pluginId) return;
  const method = message.method || "";
  const args = message.args || [];
  const expectReply = message.id != null;
  let result: unknown = null;
  try {
    switch (method) {
      case "__escape":
        handleEscape();
        return;
      case "isDarkColors":
        result = colorScheme() === "dark";
        break;
      case "setSubInput":
        subInputPlaceholder.set(asString(args, 0) || "搜索");
        subInputVisible.set(true);
        if (args[1] !== false) requestSearchFocus();
        result = true;
        break;
      case "removeSubInput":
        subInputPlaceholder.set("");
        subInputVisible.set(false);
        subInput.set("");
        lastNotifiedSubInput = "";
        result = true;
        break;
      case "setSubInputValue": {
        const text = asString(args, 0);
        lastNotifiedSubInput = text;
        subInput.set(text);
        result = true;
        break;
      }
      case "hideMainWindow":
        mainWindow()?.hide();
        result = true;
        break;
      case "showMainWindow":
        mainWindow()?.show();
        mainWindow()?.focus();
        result = true;
        break;
      case "setExpendHeight":
        pluginHeight.set(Math.max(64, Math.min(820, Number(args[0]) || 480)));
        result = true;
        break;
      case "outPlugin":
        closePlugin(args[0] === true);
        result = true;
        break;
      case "dbPut": {
        const document = (args[0] || {}) as { _id?: string };
        const id = document._id || "document";
        result = JSON.parse(DocumentStore.put(documentNamespace(pluginId), id, JSON.stringify(document)));
        break;
      }
      case "dbGet":
        result = JSON.parse(DocumentStore.get(documentNamespace(pluginId), asString(args, 0)));
        break;
      case "dbRemove": {
        const input = args[0];
        const id = typeof input === "string" ? input : (input as { _id?: string })?._id || "";
        result = JSON.parse(DocumentStore.remove(documentNamespace(pluginId), id));
        break;
      }
      case "dbAllDocs":
        result = JSON.parse(DocumentStore.allDocs(documentNamespace(pluginId), asString(args, 0)));
        break;
      case "dbStoragePut":
        result = DocumentStore.storagePut(
          storageNamespace(pluginId),
          asString(args, 0),
          JSON.stringify(args[1] ?? null),
        );
        break;
      case "dbStorageGet":
        result = JSON.parse(DocumentStore.storageGet(storageNamespace(pluginId), asString(args, 0)));
        break;
      case "dbStorageRemove":
        result = DocumentStore.storageRemove(storageNamespace(pluginId), asString(args, 0));
        break;
      case "copyText":
        result = System.clipboardWrite(asString(args, 0));
        break;
      case "copyImage":
        result = System.copyImage(asString(args, 0));
        break;
      case "copyFiles": {
        const paths = Array.isArray(args[0]) ? args[0] : [args[0]];
        result = System.copyFiles(JSON.stringify(paths));
        break;
      }
      case "getCopyedFiles":
        result = JSON.parse(System.clipboardFiles());
        break;
      case "simulateKeyboardTap": {
        const keys = Array.isArray(args[0]) ? args[0] : [args[0]];
        System.simulateKeyboardTap(keys.map(String).join("+"));
        result = true;
        break;
      }
      case "pasteText": {
        const pasteKeys = platform() === "macos" ? ["cmd", "v"] : ["ctrl", "v"];
        mainWindow()?.hide();
        await new Promise((resolve) => setTimeout(resolve, 80));
        result = System.pasteText(asString(args, 0), JSON.stringify(pasteKeys));
        break;
      }
      case "shellOpenExternal":
        result = System.openUrl(asString(args, 0));
        break;
      case "shellOpenPath":
        result = System.openPath(asString(args, 0));
        break;
      case "shellShowItemInFolder":
        result = System.showInFolder(asString(args, 0));
        break;
      case "showNotification": {
        const plugin = findPlugin(pluginId);
        const title = asString(args, 1) || (plugin ? pluginName(plugin) : pluginId);
        result = await Notifications.show({
          id: `${pluginId}-${Date.now()}`,
          title,
          body: asString(args, 0),
        });
        break;
      }
      case "preloadCall": {
        const [preloadMethod, preloadArgs] = args as [string, unknown[]];
        result = await invokePreload(pluginId, preloadMethod, preloadArgs || []);
        break;
      }
      default:
        result = null;
    }
  } catch (error) {
    if (expectReply) {
      postToPlugin({
        id: message.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return;
  }
  if (expectReply) postToPlugin({ id: message.id, result });
}

export function notifyPluginEnter(payload?: unknown): void {
  const pluginId = activePlugin();
  const plugin = pluginId ? findPlugin(pluginId) : undefined;
  if (pluginId) {
    try {
      postToPlugin({
        method: "__dbSync",
        payload: JSON.parse(System.pluginSnapshot(pluginId)),
      });
    } catch {
      // A missing snapshot should not block plugin activation.
    }
  }
  const cmd = activeCmd();
  const featureType =
    plugin?.manifest.features?.find((feature) => feature.code === cmd)?.type || "text";
  postToPlugin({
    method: "__enter",
    payload: { code: cmd, type: featureType, payload },
  });
}

export function notifyPluginOut(payload?: unknown): void {
  postToPlugin({ method: "__out", payload });
}

export function notifySubInput(text: string): void {
  if (text === lastNotifiedSubInput) return;
  lastNotifiedSubInput = text;
  postToPlugin({ method: "__subInput", text });
}

export function notifyThemeChange(dark: boolean): void {
  postToPlugin({ method: "__theme", dark });
}

export function notifyPluginKey(key: string): void {
  postToPlugin({ method: "__key", key });
}
