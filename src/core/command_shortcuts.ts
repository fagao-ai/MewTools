import { signal } from "nsh";
import { GlobalShortcut } from "nsh/desktop";
import type { CommandShortcut, InstalledPlugin, PluginFeature } from "../types";
import { mainWindow, plugins, statusMessage } from "./state";
import { commandLabel, commandType } from "./command_match";
import { pluginFeatures } from "./dynamic_features";
import {
  activeLauncherHotkey,
  activeSuperPanelHotkey,
  isPluginEnabled,
  loadSettings,
  normalizeHotkey,
  settings,
  updateSettings,
} from "./settings";
import { findPlugin, pluginIcon, pluginName } from "./plugin_loader";
import {
  captureContextForCommandType,
  commandPayloadForContext,
} from "./context_capture";
import { openPlugin } from "./actions";

const CONTEXT_COMMAND_TYPES = new Set(["over", "regex", "files", "img", "window"]);

export interface CommandTarget {
  pluginId: string;
  pluginName: string;
  cmd: string;
  cmdType: string;
  label: string;
  desc: string;
  icon: string | undefined;
}

export interface CommandShortcutValidationOptions {
  shortcuts?: CommandShortcut[];
  launcherHotkey?: string;
  superPanelHotkey?: string;
  excludeId?: string;
}

export interface AddCommandShortcutInput {
  hotkey: string;
  pluginId: string;
  cmd: string;
  cmdType: string;
  pluginName: string;
  label: string;
}

export const commandShortcutErrors = signal<Record<string, string>>({});

const registered = new Map<string, { hotkey: string }>();
let initialized = false;
let executingShortcutId = "";

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function updateError(id: string, message: string | null): void {
  const next = { ...commandShortcutErrors() };
  if (message) next[id] = message;
  else delete next[id];
  commandShortcutErrors.set(next);
}

export function listCommandTargets(
  sourcePlugins: InstalledPlugin[] = plugins(),
  enabled: (pluginId: string) => boolean = isPluginEnabled,
  featuresFor: (plugin: InstalledPlugin) => PluginFeature[] = pluginFeatures,
): CommandTarget[] {
  const targets: CommandTarget[] = [];
  for (const plugin of sourcePlugins) {
    if (!enabled(plugin.id)) continue;
    const title = pluginName(plugin);
    const icon = pluginIcon(plugin);
    for (const feature of featuresFor(plugin)) {
      let contextTarget: { label: string; cmdType: string } | null = null;
      let textTarget: { label: string; cmdType: string } | null = null;
      for (const raw of feature.cmds || []) {
        if (typeof raw !== "string" && (!raw || typeof raw !== "object")) continue;
        const type = commandType(feature, raw);
        const label = commandLabel(raw).trim();
        if (!label) continue;
        if (type === "text") {
          if (!textTarget) textTarget = { label, cmdType: "text" };
        } else if (CONTEXT_COMMAND_TYPES.has(type) && !contextTarget) {
          contextTarget = { label, cmdType: type };
        }
      }
      const selected = contextTarget || textTarget;
      if (!selected) continue;
      targets.push({
        pluginId: plugin.id,
        pluginName: title,
        cmd: feature.code,
        cmdType: selected.cmdType,
        label: selected.label,
        desc: feature.explain || title,
        icon,
      });
    }
  }
  return targets;
}

export function validateCommandShortcutHotkey(
  value: string,
  options: CommandShortcutValidationOptions = {},
): string | null {
  const hotkey = normalizeHotkey(value);
  if (!hotkey) return "快捷键不能为空";
  const shortcuts = options.shortcuts ?? settings().commandShortcuts;
  const launcherHotkey = normalizeHotkey(options.launcherHotkey ?? activeLauncherHotkey());
  const superPanelHotkey = normalizeHotkey(
    options.superPanelHotkey ?? activeSuperPanelHotkey(),
  );
  if (hotkey === launcherHotkey) return "该快捷键已被启动器占用";
  if (hotkey === superPanelHotkey) return "该快捷键已被超级面板占用";
  if (
    shortcuts.some(
      (shortcut) => shortcut.id !== options.excludeId && shortcut.hotkey === hotkey,
    )
  ) {
    return "该快捷键已被其他快捷指令占用";
  }
  return null;
}

export async function executeCommandShortcut(shortcut: CommandShortcut): Promise<void> {
  if (executingShortcutId) return;
  executingShortcutId = shortcut.id;
  try {
    const plugin = findPlugin(shortcut.pluginId);
    if (!plugin) {
      statusMessage.set(
        `快捷指令对应的插件不存在：${shortcut.pluginName || shortcut.pluginId}`,
      );
      mainWindow()?.show();
      mainWindow()?.focus();
      return;
    }
    if (!isPluginEnabled(plugin.id)) {
      statusMessage.set(`插件「${shortcut.pluginName || pluginName(plugin)}」已禁用`);
      mainWindow()?.show();
      mainWindow()?.focus();
      return;
    }
    let payload: unknown = "";
    if (CONTEXT_COMMAND_TYPES.has(shortcut.cmdType)) {
      if (shortcut.cmdType === "over" || shortcut.cmdType === "regex") {
        const launcher = mainWindow();
        if (launcher?.state()?.visible) {
          launcher.hide();
          await delay(80);
        }
      }
      const context = await captureContextForCommandType(shortcut.cmdType);
      payload = commandPayloadForContext(shortcut.cmdType, context);
    }
    openPlugin(plugin.id, shortcut.cmd, payload, shortcut.cmdType, { from: "hotkey" });
    mainWindow()?.show();
    mainWindow()?.focus();
  } finally {
    executingShortcutId = "";
  }
}

async function registerShortcut(shortcut: CommandShortcut): Promise<string | null> {
  const conflict = validateCommandShortcutHotkey(shortcut.hotkey, {
    excludeId: shortcut.id,
  });
  if (conflict) return conflict;
  try {
    const ok = await GlobalShortcut.register(shortcut.hotkey, () => {
      void executeCommandShortcut(shortcut);
    });
    if (!ok) return "快捷键注册失败，可能已被其他应用占用";
    registered.set(shortcut.id, { hotkey: shortcut.hotkey });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

export async function initCommandShortcuts(): Promise<void> {
  if (initialized) return;
  initialized = true;
  loadSettings();
  const errors: Record<string, string> = {};
  for (const shortcut of settings().commandShortcuts) {
    const error = await registerShortcut(shortcut);
    if (error) errors[shortcut.id] = error;
  }
  commandShortcutErrors.set(errors);
}

export async function addCommandShortcut(
  input: AddCommandShortcutInput,
): Promise<{ ok: boolean; shortcut?: CommandShortcut; error?: string }> {
  const hotkey = normalizeHotkey(input.hotkey);
  const pluginId = input.pluginId.trim();
  if (!pluginId) return { ok: false, error: "插件标识不能为空" };
  const conflict = validateCommandShortcutHotkey(hotkey);
  if (conflict) return { ok: false, error: conflict };
  const shortcut: CommandShortcut = {
    id: `cmd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    hotkey,
    pluginId,
    cmd: input.cmd.trim(),
    cmdType: input.cmdType || "text",
    pluginName: input.pluginName || pluginId,
    label: input.label || input.cmd,
  };
  const registerError = await registerShortcut(shortcut);
  if (registerError) return { ok: false, error: registerError };
  updateSettings({ commandShortcuts: [...settings().commandShortcuts, shortcut] });
  updateError(shortcut.id, null);
  return { ok: true, shortcut };
}

export function removeCommandShortcut(id: string): void {
  const shortcut = settings().commandShortcuts.find((item) => item.id === id);
  if (!shortcut) return;
  const active = registered.get(id);
  if (active) {
    GlobalShortcut.unregister(active.hotkey);
    registered.delete(id);
  }
  updateSettings({
    commandShortcuts: settings().commandShortcuts.filter((item) => item.id !== id),
  });
  updateError(id, null);
}
