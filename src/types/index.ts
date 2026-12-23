export type SearchItemType =
  | "app"
  | "plugin"
  | "command"
  | "mainpush"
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
  aliases?: string[];
  value?: string;
  payload?: unknown;
  icon?: string;
  section?: "recent" | "plugins" | "clipboard" | "dynamic";
  sectionFirst?: boolean;
  sectionTotal?: number;
  mainPush?: {
    option: MainPushResult;
    action: MainPushAction;
    featureCode: string;
    featureType: string;
  };
}

export interface MainPushResult {
  text: string;
  title?: string;
  icon?: string;
}

export interface MainPushAction {
  code: string;
  type: string;
  payload: unknown;
  inputState?: Record<string, unknown>;
}

export interface PluginManifest {
  pluginName?: string;
  title?: string;
  name?: string;
  version?: string;
  description?: string;
  author?: string;
  homepage?: string;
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

export interface MarketPlugin {
  name: string;
  title: string;
  description: string;
  version: string;
  logo: string;
  author: string;
  homepage: string;
  size: number;
  categoryId: number | null;
  categoryTitle: string;
  downloadCount: number;
  updatedAt: number;
  publishedAt: number;
  sourceType: "open_source" | "closed_source" | "";
  sourceLabel: string;
  platform?: string[];
}

export interface MarketBanner {
  id: string;
  title: string;
  imageUrl: string;
  linkUrl: string;
}

export interface MarketCategory {
  key: string;
  title: string;
  description: string;
  icon: string;
  plugins: MarketPlugin[];
}

export interface MarketNavigationItem {
  key: string;
  title: string;
  description: string;
  icon?: string;
  count?: number;
  showDescription?: boolean;
}

export interface MarketStorefrontSection {
  key: string;
  type: "banner" | "navigation" | "fixed" | "random";
  title?: string;
  items?: MarketBanner[];
  categories?: MarketNavigationItem[];
  plugins?: MarketPlugin[];
}

export interface MarketStorefront {
  sections: MarketStorefrontSection[];
  categories: Record<string, MarketCategory>;
}

export type MarketDownloadStatus =
  | "downloading"
  | "installing"
  | "success"
  | "error"
  | "cancelled";

export interface MarketDownloadState {
  status: MarketDownloadStatus;
  progress: number | null;
  receivedBytes: number;
  totalBytes: number;
  error?: string;
}

export interface MarketInstallResult {
  ok: boolean;
  id?: string;
  name?: string;
  title?: string;
  version?: string;
  dir?: string;
  error?: string;
}

export interface MarketCatalogSnapshot {
  plugins: MarketPlugin[];
  storefront: MarketStorefront;
  fetchedAt: number;
}

export type PluginEnterFrom = "main" | "panel" | "hotkey" | "redirect";

export interface PendingEnterExtra {
  option?: unknown;
  inputState?: unknown;
  from?: PluginEnterFrom;
}

export interface CommandShortcut {
  id: string;
  hotkey: string;
  pluginId: string;
  cmd: string;
  cmdType: string;
  pluginName: string;
  label: string;
}

export type AppTheme = "system" | "light" | "dark";
export type AccentColor = "green" | "blue" | "purple" | "orange" | "red" | "pink";

export interface AppSettings {
  hotkey: string;
  superPanelHotkey: string;
  commandShortcuts: CommandShortcut[];
  theme: AppTheme;
  accent: AccentColor;
  launchAtLogin: boolean;
  disabledPlugins: string[];
  uninstalledPlugins: string[];
}

export interface SuperPanelContext {
  text: string;
  files: ClipboardFile[];
  image: string | null;
  windowInfo: ActiveWindowInfo | null;
  source: "selection" | "clipboard" | "files" | "image" | "window" | "none";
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
  pluginId?: string;
  payload?: unknown;
  text?: string;
  key?: string;
  dark?: boolean;
  primaryColor?: string;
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
