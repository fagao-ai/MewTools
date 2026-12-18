export type SearchItemType =
  | "app"
  | "plugin"
  | "command"
  | "clipboard"
  | "calculator"
  | "setting";
export type LauncherMode = "launcher" | "list" | "webview";

export interface SearchItem {
  id: string;
  name: string;
  desc?: string;
  type: SearchItemType;
  pluginId?: string;
  cmd?: string;
  cmdType?: string;
  path?: string;
  exec?: string;
  value?: string;
  payload?: unknown;
  icon?: string;
  section?: "recent" | "plugins" | "clipboard";
  sectionFirst?: boolean;
  sectionTotal?: number;
}

export interface PluginManifest {
  pluginName?: string;
  title?: string;
  name?: string;
  version?: string;
  description?: string;
  main?: string;
  preload?: string;
  logo?: string;
  features?: PluginFeature[];
}

export interface PluginFeature {
  code: string;
  label?: string;
  type?: string;
  cmds: (string | PluginCommandOption)[];
  explain?: string;
  icon?: string;
  platform?: string | string[];
  mainHide?: boolean;
  mainPush?: boolean;
}

export interface WindowMatch {
  app?: string | string[];
  class?: string | string[];
  className?: string | string[];
  title?: string;
}

export interface PluginCommandOption {
  label?: string;
  type?: string;
  match?: string | WindowMatch;
  regex?: string;
  exclude?: string;
  extensions?: string[];
  fileType?: "file" | "directory";
  minLength?: number;
  maxLength?: number;
}

export interface ActiveWindowInfo {
  app: string;
  title: string;
  bundleId?: string;
  className?: string;
  pid?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  isFullscreen?: boolean;
}

export interface InstalledPlugin {
  id: string;
  dir: string;
  manifest: PluginManifest;
}

export interface AppSettings {
  hotkey: string;
  launchAtLogin: boolean;
  disabledPlugins: string[];
  uninstalledPlugins: string[];
}

export interface ClipboardItem {
  id: string;
  text: string;
  ts: number;
}

export interface ClipboardFile {
  path: string;
  name: string;
  isDirectory: boolean;
  isFile: boolean;
}

export interface BridgeMessage {
  id?: number;
  method?: string;
  args?: unknown[];
  windowId?: string;
  payload?: unknown;
  text?: string;
  key?: string;
  dark?: boolean;
  result?: unknown;
  error?: string;
}

export interface ListItem {
  id?: string;
  title?: string;
  name?: string;
  desc?: string;
  description?: string;
  value?: string;
  payload?: unknown;
  icon?: string;
}
