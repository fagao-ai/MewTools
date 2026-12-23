import { colorScheme, Notifications } from "nsh";
import { displays } from "nsh/desktop";
import { platform } from "os";
import { DocumentStore, System } from "mewtools-native";
import type { BridgeMessage } from "../types";
import {
  activeCmd,
  activeCmdType,
  activePlugin,
  mainWindow,
  pendingExtra,
  pluginHeight,
  plugins,
  query,
  subInput,
  subInputPlaceholder,
  subInputVisible,
} from "./state";
import { closePlugin, handleEscape, openPlugin } from "./actions";
import { findPlugin, pluginName, pluginPreload } from "./plugin_loader";
import { sidecarCall, startSidecarIfNeeded } from "./sidecar";
import {
  getDynamicFeatures,
  pluginFeatures,
  removeDynamicFeature,
  setDynamicFeature,
} from "./dynamic_features";
import { planRedirect } from "./redirect";
import { isPluginEnabled } from "./settings";
import {
  applyBrowserWindowCall,
  browserWindowIdsForPlugin,
  createPluginBrowserWindow,
  forwardIpcToWindow,
  postToPluginWindow,
  sendToParentFromWindow,
  sendToWindowByNumericId,
} from "./browser_windows";
import {
  registerMainPushCallbacks,
  resolveMainPushQuery,
  resolveMainPushSelect,
} from "./main_push";
import {
  blurSearchInput,
  focusSearchInput,
  requestSearchFocus,
  selectSearchInput,
} from "./input";
import { colors } from "./theme";

const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
let lastNotifiedSubInput = "";

export function resetBridgeState(): void {
  lastNotifiedSubInput = "";
  pending.clear();
}

export function postToPlugin(message: BridgeMessage): void {
  const pluginId = activePlugin();
  if (pluginId) postToPluginWindow(pluginId, "main", message);
}

function postToWindow(pluginId: string, windowId: string, message: BridgeMessage): void {
  postToPluginWindow(pluginId, windowId, message);
}

function documentNamespace(pluginId: string): string {
  return `plugin/${pluginId}/doc`;
}

function storageNamespace(pluginId: string): string {
  return `plugin/${pluginId}/storage`;
}

function attachmentNamespace(pluginId: string): string {
  return `plugin/${pluginId}/attachment`;
}

function asString(args: unknown[] | undefined, index: number): string {
  return String(args?.[index] ?? "");
}

function finiteNumber(value: unknown): number | undefined {
  if (value == null || value === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function runtimeSnapshot(): Record<string, unknown> {
  const paths: Record<string, string> = {};
  for (const name of [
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
  ]) {
    const value = System.getPath(name);
    if (value) paths[name] = value;
  }
  const currentPlugin = activePlugin();
  if (currentPlugin && paths.plugins) paths.module = `${paths.plugins}/${currentPlugin}`;
  let systemInfo: unknown = {};
  try {
    systemInfo = JSON.parse(System.systemInfo());
  } catch {
    systemInfo = {};
  }
  let clipboardFiles: unknown = [];
  try {
    clipboardFiles = JSON.parse(System.clipboardFiles());
  } catch {
    clipboardFiles = [];
  }
  let cursor: unknown = { x: 0, y: 0 };
  try {
    cursor = JSON.parse(System.cursorPosition());
  } catch {
    cursor = { x: 0, y: 0 };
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
      size: {
        width: display.bounds.size.width,
        height: display.bounds.size.height,
      },
      primary: display.primary,
      name: display.name,
      scaleFactor: display.scaleFactor,
      refreshRate: display.refreshRate ?? null,
      cutouts: display.cutouts,
      rotation: 0,
      internal: false,
      colorDepth: 24,
      depthPerComponent: 8,
      colorSpace: "srgb",
      monochrome: false,
      accelerometerSupport: "unknown",
      touchSupport: "unknown",
    }));
  } catch {
    displayList = [];
  }
  return {
    paths,
    appPath: System.appPath(),
    nativeId: System.nativeId(),
    windowType: "main",
    dark: colorScheme() === "dark",
    primaryColor: colors.primary(),
    systemInfo,
    clipboardFiles,
    cursor,
    displays: displayList,
  };
}

function notifyRuntimeInfo(): void {
  postToPlugin({ method: "__runtimeInfo", payload: runtimeSnapshot() });
}

function notifyClipboardFiles(): void {
  try {
    postToPlugin({
      method: "__clipboardFiles",
      payload: JSON.parse(System.clipboardFiles()),
    });
  } catch {
    // Clipboard inspection failures should not break plugin calls.
  }
}

function notifyCurrentFolder(): void {
  postToPlugin({ method: "__runtimeInfo", payload: { currentFolder: System.currentFolderPath() } });
}

function notifyRuntimeFeatures(pluginId: string): void {
  postToPlugin({
    method: "__runtimeInfo",
    payload: { features: getDynamicFeatures(pluginId) },
  });
}

function pasteKeyList(): string[] {
  return platform() === "macos" ? ["cmd", "v"] : ["ctrl", "v"];
}

function pasteKeyCombo(): string {
  return platform() === "macos" ? "cmd+v" : "ctrl+v";
}

async function withHiddenWindow<T>(action: () => T | Promise<T>): Promise<T> {
  mainWindow()?.hide();
  await new Promise((resolve) => setTimeout(resolve, 100));
  return action();
}

async function hideThenCopyAndPaste(copy: () => boolean): Promise<boolean> {
  return withHiddenWindow(async () => {
    if (!copy()) return false;
    await new Promise((resolve) => setTimeout(resolve, 80));
    System.simulateKeyboardTap(pasteKeyCombo());
    return true;
  });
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

  const active = activePlugin();
  const claimedPlugin = typeof message.pluginId === "string" ? message.pluginId : "";
  const pluginId = claimedPlugin && findPlugin(claimedPlugin) ? claimedPlugin : active;
  if (!pluginId) return;
  const method = message.method || "";
  const args = message.args || [];
  const senderWindowId =
    typeof message.windowId === "string" && message.windowId ? message.windowId : "main";
  const expectReply = message.id != null;
  let result: unknown = null;
  try {
    switch (method) {
      case "mainPushRegister": {
        const info = args[0] as { query?: boolean; select?: boolean } | undefined;
        registerMainPushCallbacks(pluginId, senderWindowId, info || {});
        result = true;
        break;
      }
      case "mainPushResult":
        resolveMainPushQuery(pluginId, asString(args, 0), args[1]);
        result = true;
        break;
      case "mainPushSelectResult":
        resolveMainPushSelect(pluginId, asString(args, 0), args[1]);
        result = true;
        break;
      case "createBrowserWindow":
        result = createPluginBrowserWindow(pluginId, senderWindowId, args[0]);
        break;
      case "browserWindowCall":
        result = applyBrowserWindowCall(
          pluginId,
          asString(args, 0),
          asString(args, 1),
          Array.isArray(args[2]) ? args[2] : [],
        );
        break;
      case "browserWindowWebContentsSend":
        result = forwardIpcToWindow(
          pluginId,
          senderWindowId,
          asString(args, 0),
          args[1],
          Array.isArray(args[2]) ? args[2] : [],
        );
        break;
      case "sendToParent":
        result = sendToParentFromWindow(
          pluginId,
          senderWindowId,
          args[0],
          Array.isArray(args[1]) ? args[1] : [],
        );
        break;
      case "ipcSendTo":
        result = sendToWindowByNumericId(
          pluginId,
          senderWindowId,
          Number(args[0]) || 0,
          args[1],
          Array.isArray(args[2]) ? args[2] : [],
        );
        break;
      case "preloadHostEvent":
        result = await invokePreload(pluginId, "__hostEvent", [
          String(args[0] || ""),
          args[1] ?? null,
        ]);
        break;
      case "__escape":
        handleEscape();
        return;
      case "__sidecarHostReply": {
        const payload = args[0] as { requestId?: string; result?: unknown; error?: string } | undefined;
        if (!payload?.requestId) return;
        const response = payload.error
          ? { error: payload.error }
          : { result: payload.result === undefined ? null : payload.result };
        System.sidecarHostReply(pluginId, String(payload.requestId), JSON.stringify(response));
        return;
      }
      case "refreshRuntime":
        notifyRuntimeInfo();
        return;
      case "refreshCurrentFolder":
        notifyCurrentFolder();
        return;
      case "refreshClipboardFiles":
        notifyClipboardFiles();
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
      case "subInputFocus":
        requestSearchFocus();
        result = true;
        break;
      case "subInputBlur":
        blurSearchInput();
        result = true;
        break;
      case "subInputSelect": {
        const text = subInput() || query();
        focusSearchInput();
        selectSearchInput(text.length);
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
      case "dbAttachmentPut":
        result = DocumentStore.attachmentPut(
          attachmentNamespace(pluginId),
          asString(args, 0),
          JSON.stringify(args[1] ?? null),
        );
        break;
      case "dbAttachmentRemove":
        result = DocumentStore.attachmentRemove(attachmentNamespace(pluginId), asString(args, 0));
        break;
      case "copyText":
        result = System.clipboardWrite(asString(args, 0));
        notifyClipboardFiles();
        break;
      case "copyImage":
        result = System.copyImage(asString(args, 0));
        notifyClipboardFiles();
        break;
      case "copyFiles": {
        const paths = Array.isArray(args[0]) ? args[0] : [args[0]];
        result = System.copyFiles(JSON.stringify(paths));
        notifyClipboardFiles();
        break;
      }
      case "getCopyedFiles":
        result = JSON.parse(System.clipboardFiles());
        break;
      case "getCopyedImage":
        result = System.clipboardImage() || null;
        break;
      case "getFeatures":
        result = getDynamicFeatures(
          pluginId,
          Array.isArray(args[0]) ? args[0].map(String) : undefined,
        );
        break;
      case "setFeature":
        result = setDynamicFeature(pluginId, args[0]);
        notifyRuntimeFeatures(pluginId);
        break;
      case "removeFeature":
        result = removeDynamicFeature(pluginId, asString(args, 0));
        notifyRuntimeFeatures(pluginId);
        break;
      case "redirect": {
        const enabledPlugins = plugins().filter((plugin) => isPluginEnabled(plugin.id));
        const plan = planRedirect(enabledPlugins, getDynamicFeatures, args[0], args[1]);
        if (plan.kind === "plugin") {
          if (activePlugin() && activePlugin() !== plan.pluginId) {
            notifyPluginOut({ isKill: false });
          }
          openPlugin(plan.pluginId, plan.featureCode, plan.payload, plan.cmdType);
          result = true;
        } else if (plan.kind === "search") {
          if (activePlugin()) closePlugin();
          mainWindow()?.show();
          mainWindow()?.focus();
          query.set(plan.query);
          requestSearchFocus();
          result = true;
        } else {
          result = false;
        }
        break;
      }
      case "readCurrentFolderPath":
        result = System.currentFolderPath();
        break;
      case "readCurrentBrowserUrl":
        result = await System.readCurrentBrowserUrl();
        break;
      case "simulateKeyboardTap": {
        const keys = Array.isArray(args[0]) ? args[0] : [args[0]];
        System.simulateKeyboardTap(keys.map(String).join("+"));
        result = true;
        break;
      }
      case "simulateMouseMove": {
        const x = finiteNumber(args[0]);
        const y = finiteNumber(args[1]);
        result = x !== undefined && y !== undefined && System.mouseMove(x, y);
        break;
      }
      case "simulateMouseClick":
        result = System.mouseClick(finiteNumber(args[0]), finiteNumber(args[1]));
        break;
      case "simulateMouseDoubleClick":
        result = System.mouseDoubleClick(finiteNumber(args[0]), finiteNumber(args[1]));
        break;
      case "simulateMouseRightClick":
        result = System.mouseRightClick(finiteNumber(args[0]), finiteNumber(args[1]));
        break;
      case "simulateMouseScroll": {
        const deltaX = finiteNumber(args[0]) ?? 0;
        const deltaY = finiteNumber(args[1]) ?? 0;
        result = System.mouseScroll(deltaX, deltaY);
        break;
      }
      case "pasteText": {
        await withHiddenWindow(() => {
          result = System.pasteText(asString(args, 0), JSON.stringify(pasteKeyList()));
        });
        break;
      }
      case "hideMainWindowPasteText": {
        await withHiddenWindow(() => {
          result = System.pasteText(asString(args, 0), JSON.stringify(pasteKeyList()));
        });
        break;
      }
      case "hideMainWindowPasteImage": {
        const source = asString(args, 0);
        result = await hideThenCopyAndPaste(() => System.copyImage(source));
        break;
      }
      case "hideMainWindowPasteFile": {
        const raw = args[0];
        const paths = Array.isArray(raw) ? raw.map(String) : [String(raw ?? "")];
        result = await hideThenCopyAndPaste(() =>
          System.copyFiles(JSON.stringify(paths.filter((path) => path.length > 0))),
        );
        break;
      }
      case "hideMainWindowTypeString": {
        await withHiddenWindow(() => {
          result = System.typeText(asString(args, 0));
        });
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
      case "showOpenDialog": {
        const response = JSON.parse(
          await System.pickPaths(JSON.stringify(args[0] ?? {})),
        ) as { ok: boolean; paths?: string[]; error?: string };
        if (!response.ok) throw new Error(response.error || "无法打开文件选择器");
        result = response.paths && response.paths.length > 0 ? response.paths : null;
        break;
      }
      case "showSaveDialog": {
        const response = JSON.parse(
          await System.pickSavePath(JSON.stringify(args[0] ?? {})),
        ) as { ok: boolean; path?: string | null; error?: string };
        if (!response.ok) throw new Error(response.error || "无法打开保存对话框");
        result = response.path ?? null;
        break;
      }
      case "selectFile": {
        const options =
          args[0] && typeof args[0] === "object"
            ? (args[0] as Record<string, unknown>)
            : {};
        const response = JSON.parse(await System.pickPaths(JSON.stringify(options))) as {
          ok: boolean;
          paths?: string[];
          error?: string;
        };
        if (!response.ok) throw new Error(response.error || "无法打开文件选择器");
        const paths = response.paths || [];
        result = options.multiple === true ? paths : (paths[0] ?? null);
        break;
      }
      case "selectDirectory": {
        const options =
          args[0] && typeof args[0] === "object"
            ? (args[0] as Record<string, unknown>)
            : {};
        const properties = ["openDirectory"];
        if (options.multiple === true) properties.push("multiSelections");
        const response = JSON.parse(
          await System.pickPaths(JSON.stringify({ ...options, type: "directory", properties })),
        ) as { ok: boolean; paths?: string[]; error?: string };
        if (!response.ok) throw new Error(response.error || "无法打开目录选择器");
        const paths = response.paths || [];
        result = options.multiple === true ? paths : (paths[0] ?? null);
        break;
      }
      case "shellTrashItem":
        result = await System.moveToTrash(asString(args, 0));
        break;
      case "shellBeep":
        System.beep();
        result = true;
        break;
      case "screenCapture": {
        const url = await System.screenCapture();
        result = { isOk: !!url, url: url || "" };
        break;
      }
      case "screenColorPick": {
        const raw = await System.pickScreenColor();
        result = raw ? JSON.parse(raw) : null;
        break;
      }
      case "getFileIcon": {
        const url = await System.fileIcon(asString(args, 0));
        result = url || null;
        break;
      }
      case "__globalCall":
      case "__globalAwait":
      case "__invokeFunctionRef":
        result = await invokePreload(pluginId, method, args);
        break;
      case "preloadCall": {
        const [preloadPath, preloadArgs] = args as [string, unknown[]];
        result = await invokePreload(pluginId, "__globalCall", [preloadPath, preloadArgs || []]);
        break;
      }
      default:
        result = null;
    }
  } catch (error) {
    if (expectReply) {
      postToWindow(pluginId, senderWindowId, {
        id: message.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return;
  }
  if (expectReply) postToWindow(pluginId, senderWindowId, { id: message.id, result });
}

function notifyPreloadHostEvent(
  pluginId: string,
  kind: "enter" | "out" | "theme",
  payload: unknown,
): void {
  const plugin = findPlugin(pluginId);
  if (!plugin || !pluginPreload(plugin)) return;
  void invokePreload(pluginId, "__hostEvent", [kind, payload]).catch(() => {
    // Preload lifecycle callbacks are optional and must not block the page.
  });
}

export function notifyPluginEnter(payload?: unknown): void {
  const pluginId = activePlugin();
  const plugin = pluginId ? findPlugin(pluginId) : undefined;
  notifyRuntimeInfo();
  notifyCurrentFolder();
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
  const feature = plugin
    ? pluginFeatures(plugin).find((candidate) => candidate.code === cmd)
    : undefined;
  let featureType = activeCmdType() || feature?.type || "text";
  if (!activeCmdType() && feature) {
    const typedCommand = (feature.cmds || []).find(
      (candidate) =>
        typeof candidate === "object" &&
        candidate !== null &&
        candidate.type &&
        candidate.type !== "text",
    );
    if (typedCommand && typeof typedCommand === "object" && typedCommand.type) {
      featureType = typedCommand.type;
    }
  }
  const extra = pendingExtra();
  const enterPayload: Record<string, unknown> = {
    code: cmd ?? "",
    type: featureType,
    payload: payload == null ? "" : payload,
    from: extra?.from ?? "main",
  };
  if (extra && extra.option !== undefined) enterPayload.option = extra.option;
  if (extra && extra.inputState !== undefined) enterPayload.inputState = extra.inputState;
  postToPlugin({ method: "__enter", payload: enterPayload });
  if (pluginId) {
    notifyPreloadHostEvent(pluginId, "theme", {
      dark: colorScheme() === "dark",
      primaryColor: colors.primary(),
    });
    notifyPreloadHostEvent(pluginId, "enter", enterPayload);
  }
}

export function notifyPluginOut(payload?: unknown): void {
  const pluginId = activePlugin();
  if (pluginId) notifyPreloadHostEvent(pluginId, "out", payload);
  postToPlugin({ method: "__out", payload });
}

export function notifySubInput(text: string): void {
  if (text === lastNotifiedSubInput) return;
  lastNotifiedSubInput = text;
  postToPlugin({ method: "__subInput", text });
}

export function notifyThemeChange(dark: boolean): void {
  const pluginId = activePlugin();
  if (!pluginId) return;
  const primaryColor = colors.primary();
  const message: BridgeMessage = { method: "__theme", dark, primaryColor };
  postToWindow(pluginId, "main", message);
  for (const windowId of browserWindowIdsForPlugin(pluginId)) {
    postToWindow(pluginId, windowId, message);
  }
  notifyPreloadHostEvent(pluginId, "theme", { dark, primaryColor });
}

export function notifyPluginKey(key: string): void {
  postToPlugin({ method: "__key", key });
}
