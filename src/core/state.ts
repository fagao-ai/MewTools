import { signal } from "nsh";
import type {
  ClipboardFile,
  ClipboardItem,
  InstalledPlugin,
  LauncherMode,
  ListItem,
  PendingEnterExtra,
  SearchItem,
} from "../types";
import type { WindowRef } from "nsh/desktop";

export const LAUNCHER_CARD_COLUMNS = 9;

export const query = signal("");
export const items = signal<SearchItem[]>([]);
export const selectedIndex = signal(0);
export const recentExpanded = signal(false);
export const launcherMode = signal<LauncherMode>("launcher");
export const activePlugin = signal<string | null>(null);
export const activeCmd = signal<string | null>(null);
export const activeCmdType = signal<string | null>(null);
export const activePluginDir = signal<string | null>(null);
export const subInput = signal("");
export const subInputPlaceholder = signal("");
export const subInputVisible = signal(false);
export const plugins = signal<InstalledPlugin[]>([]);
export const clipboardHistory = signal<ClipboardItem[]>([]);
export const clipboardFiles = signal<ClipboardFile[]>([]);
export const clipboardImage = signal<string | null>(null);
export const clipboardText = signal("");
export const mainWindow = signal<WindowRef | null>(null);
export const pluginHeight = signal(480);
export const statusMessage = signal("");
export const listItems = signal<ListItem[]>([]);
export const selectedListIndex = signal(0);
export const pendingPayload = signal<unknown>(null);
export const pendingExtra = signal<PendingEnterExtra | null>(null);
export const inputFocusTick = signal(0);
