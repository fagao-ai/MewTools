import { setColorScheme, signal } from "nsh";
import { Application, GlobalShortcut } from "nsh/desktop";
import { DocumentStore } from "mewtools-native";
import type { AccentColor, AppSettings, AppTheme, CommandShortcut } from "../types";

const NAMESPACE = "app";
const STORAGE_KEY = "settings-v1";
export const DEFAULT_HOTKEY = "alt+space";
export const DEFAULT_SUPER_PANEL_HOTKEY = "alt+shift+space";

const DEFAULTS: AppSettings = {
  hotkey: DEFAULT_HOTKEY,
  superPanelHotkey: DEFAULT_SUPER_PANEL_HOTKEY,
  commandShortcuts: [],
  theme: "system",
  accent: "green",
  launchAtLogin: false,
  disabledPlugins: [],
  uninstalledPlugins: [],
};

export const settings = signal<AppSettings>({ ...DEFAULTS });
export const hotkeyStatus = signal<"idle" | "ok" | "failed">("idle");
export const hotkeyError = signal("");
export const superPanelHotkeyStatus = signal<"idle" | "ok" | "failed">("idle");
export const superPanelHotkeyError = signal("");

let loaded = false;
let registeredHotkey = "";
let launcherCallback: (() => void) | null = null;
let registeredSuperPanelHotkey = "";
let superPanelCallback: (() => void) | null = null;

function uniqueStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === "string" && item.length > 0))];
}

const ACCENT_COLORS: AccentColor[] = ["green", "blue", "purple", "orange", "red", "pink"];

function normalizeTheme(value: unknown): AppTheme {
  return value === "light" || value === "dark" ? value : "system";
}

function normalizeAccent(value: unknown): AccentColor {
  return typeof value === "string" && (ACCENT_COLORS as string[]).includes(value)
    ? (value as AccentColor)
    : "green";
}

function applyThemeMode(mode: AppTheme): void {
  try {
    setColorScheme(mode);
  } catch {
    // Appearance switching is best-effort; the app still renders with the system scheme.
  }
}

function normalizeCommandShortcuts(value: unknown): CommandShortcut[] {
  if (!Array.isArray(value)) return [];
  const shortcuts: CommandShortcut[] = [];
  const seenHotkeys = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const record = raw as Record<string, unknown>;
    const hotkey = typeof record.hotkey === "string" ? normalizeHotkey(record.hotkey) : "";
    const pluginId = typeof record.pluginId === "string" ? record.pluginId.trim() : "";
    if (!hotkey || !pluginId || seenHotkeys.has(hotkey)) continue;
    seenHotkeys.add(hotkey);
    const cmd = typeof record.cmd === "string" ? record.cmd : "";
    shortcuts.push({
      id:
        typeof record.id === "string" && record.id
          ? record.id
          : `cmd-${pluginId}-${cmd}-${hotkey}`,
      hotkey,
      pluginId,
      cmd,
      cmdType:
        typeof record.cmdType === "string" && record.cmdType ? record.cmdType : "text",
      pluginName:
        typeof record.pluginName === "string" && record.pluginName
          ? record.pluginName
          : pluginId,
      label: typeof record.label === "string" && record.label ? record.label : cmd,
    });
  }
  return shortcuts;
}

function normalizeSettings(raw: Partial<AppSettings> | null | undefined): AppSettings {
  const hotkey = typeof raw?.hotkey === "string" && raw.hotkey.trim() ? raw.hotkey.trim() : DEFAULT_HOTKEY;
  const superPanelHotkey =
    typeof raw?.superPanelHotkey === "string" && raw.superPanelHotkey.trim()
      ? raw.superPanelHotkey.trim()
      : DEFAULT_SUPER_PANEL_HOTKEY;
  return {
    hotkey,
    superPanelHotkey,
    commandShortcuts: normalizeCommandShortcuts(raw?.commandShortcuts),
    theme: normalizeTheme(raw?.theme),
    accent: normalizeAccent(raw?.accent),
    launchAtLogin: raw?.launchAtLogin === true,
    disabledPlugins: uniqueStrings(raw?.disabledPlugins),
    uninstalledPlugins: uniqueStrings(raw?.uninstalledPlugins),
  };
}

function persist(next: AppSettings): void {
  try {
    DocumentStore.storagePut(NAMESPACE, STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Settings remain available in memory even if persistence fails.
  }
}

export function loadSettings(): AppSettings {
  if (loaded) return settings();
  loaded = true;
  try {
    const raw = DocumentStore.storageGet(NAMESPACE, STORAGE_KEY);
    const parsed = JSON.parse(raw) as Partial<AppSettings> | null;
    const next = normalizeSettings(parsed);
    settings.set(next);
    applyThemeMode(next.theme);
    return next;
  } catch {
    settings.set({ ...DEFAULTS });
    applyThemeMode(DEFAULTS.theme);
    return settings();
  }
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const previous = settings();
  const next = normalizeSettings({ ...previous, ...patch });
  persist(next);
  settings.set(next);
  if (previous.theme !== next.theme) applyThemeMode(next.theme);
  return next;
}

export function isPluginEnabled(pluginId: string): boolean {
  return !settings().disabledPlugins.includes(pluginId);
}

export function normalizeHotkey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .split("+")
    .map((part) => part.trim())
    .filter(Boolean)
    .join("+");
}

export function activeLauncherHotkey(): string {
  return registeredHotkey || normalizeHotkey(settings().hotkey);
}

export function activeSuperPanelHotkey(): string {
  return registeredSuperPanelHotkey || normalizeHotkey(settings().superPanelHotkey);
}

export async function applyLauncherHotkey(
  value: string,
): Promise<{ ok: boolean; hotkey: string; error?: string }> {
  const hotkey = normalizeHotkey(value);
  if (!hotkey) {
    const message = "快捷键不能为空";
    hotkeyStatus.set("failed");
    hotkeyError.set(message);
    return { ok: false, hotkey: settings().hotkey, error: message };
  }
  if (hotkey === registeredSuperPanelHotkey) {
    const message = "该快捷键已被超级面板占用";
    hotkeyStatus.set("failed");
    hotkeyError.set(message);
    return { ok: false, hotkey: settings().hotkey, error: message };
  }
  if (settings().commandShortcuts.some((shortcut) => shortcut.hotkey === hotkey)) {
    const message = "该快捷键已被快捷指令占用";
    hotkeyStatus.set("failed");
    hotkeyError.set(message);
    return { ok: false, hotkey: settings().hotkey, error: message };
  }
  if (hotkey === registeredHotkey) {
    updateSettings({ hotkey });
    hotkeyStatus.set("ok");
    hotkeyError.set("");
    return { ok: true, hotkey };
  }
  try {
    const registered = await GlobalShortcut.register(hotkey, () => launcherCallback?.());
    if (!registered) {
      const message = "快捷键注册失败，可能已被其他应用占用";
      hotkeyStatus.set("failed");
      hotkeyError.set(message);
      return { ok: false, hotkey: settings().hotkey, error: message };
    }
    if (registeredHotkey && registeredHotkey !== hotkey) {
      GlobalShortcut.unregister(registeredHotkey);
    }
    registeredHotkey = hotkey;
    updateSettings({ hotkey });
    hotkeyStatus.set("ok");
    hotkeyError.set("");
    return { ok: true, hotkey };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    hotkeyStatus.set("failed");
    hotkeyError.set(message);
    return { ok: false, hotkey: settings().hotkey, error: message };
  }
}

export async function initLauncherHotkey(callback: () => void): Promise<void> {
  launcherCallback = callback;
  loadSettings();
  const preferred = normalizeHotkey(settings().hotkey) || DEFAULT_HOTKEY;
  const result = await applyLauncherHotkey(preferred);
  if (result.ok || preferred === DEFAULT_HOTKEY) return;
  try {
    const fallback = await GlobalShortcut.register(DEFAULT_HOTKEY, () => launcherCallback?.());
    if (fallback) {
      registeredHotkey = DEFAULT_HOTKEY;
      hotkeyStatus.set("failed");
      hotkeyError.set(`原快捷键不可用，已临时回退到 ${DEFAULT_HOTKEY}`);
    }
  } catch {
    // Neither the preferred nor the default shortcut could be registered.
  }
}

export async function applySuperPanelHotkey(
  value: string,
): Promise<{ ok: boolean; hotkey: string; error?: string }> {
  const hotkey = normalizeHotkey(value);
  if (!hotkey) {
    const message = "快捷键不能为空";
    superPanelHotkeyStatus.set("failed");
    superPanelHotkeyError.set(message);
    return { ok: false, hotkey: settings().superPanelHotkey, error: message };
  }
  if (hotkey === registeredHotkey) {
    const message = "该快捷键已被启动器占用";
    superPanelHotkeyStatus.set("failed");
    superPanelHotkeyError.set(message);
    return { ok: false, hotkey: settings().superPanelHotkey, error: message };
  }
  if (settings().commandShortcuts.some((shortcut) => shortcut.hotkey === hotkey)) {
    const message = "该快捷键已被快捷指令占用";
    superPanelHotkeyStatus.set("failed");
    superPanelHotkeyError.set(message);
    return { ok: false, hotkey: settings().superPanelHotkey, error: message };
  }
  if (hotkey === registeredSuperPanelHotkey) {
    updateSettings({ superPanelHotkey: hotkey });
    superPanelHotkeyStatus.set("ok");
    superPanelHotkeyError.set("");
    return { ok: true, hotkey };
  }
  try {
    const registered = await GlobalShortcut.register(hotkey, () => superPanelCallback?.());
    if (!registered) {
      const message = "快捷键注册失败，可能已被其他应用占用";
      superPanelHotkeyStatus.set("failed");
      superPanelHotkeyError.set(message);
      return { ok: false, hotkey: settings().superPanelHotkey, error: message };
    }
    if (registeredSuperPanelHotkey && registeredSuperPanelHotkey !== hotkey) {
      GlobalShortcut.unregister(registeredSuperPanelHotkey);
    }
    registeredSuperPanelHotkey = hotkey;
    updateSettings({ superPanelHotkey: hotkey });
    superPanelHotkeyStatus.set("ok");
    superPanelHotkeyError.set("");
    return { ok: true, hotkey };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    superPanelHotkeyStatus.set("failed");
    superPanelHotkeyError.set(message);
    return { ok: false, hotkey: settings().superPanelHotkey, error: message };
  }
}

export async function initSuperPanelHotkey(callback: () => void): Promise<void> {
  superPanelCallback = callback;
  loadSettings();
  const preferred =
    normalizeHotkey(settings().superPanelHotkey) || DEFAULT_SUPER_PANEL_HOTKEY;
  const result = await applySuperPanelHotkey(preferred);
  if (result.ok || preferred === DEFAULT_SUPER_PANEL_HOTKEY) return;
  try {
    const fallback = await GlobalShortcut.register(
      DEFAULT_SUPER_PANEL_HOTKEY,
      () => superPanelCallback?.(),
    );
    if (fallback) {
      registeredSuperPanelHotkey = DEFAULT_SUPER_PANEL_HOTKEY;
      superPanelHotkeyStatus.set("failed");
      superPanelHotkeyError.set(
        `原快捷键不可用，已临时回退到 ${DEFAULT_SUPER_PANEL_HOTKEY}`,
      );
    }
  } catch {
    // Neither the preferred nor the default shortcut could be registered.
  }
}

export async function setLaunchAtLogin(
  enabled: boolean,
): Promise<{ ok: boolean; error?: string }> {
  try {
    await Application.setLaunchAtLogin(enabled);
    updateSettings({ launchAtLogin: enabled });
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function refreshLaunchAtLogin(): Promise<boolean> {
  try {
    const enabled = await Application.launchAtLogin();
    if (enabled !== settings().launchAtLogin) updateSettings({ launchAtLogin: enabled });
    return enabled;
  } catch {
    return settings().launchAtLogin;
  }
}
