import { colorScheme, effect, mount, Text, View } from "nsh";
import { Application, Tray, Window } from "nsh/desktop";
import trayIcon from "./assets/tray.png";
import { colors } from "./src/core/theme";
import { filterItems, refreshAppsOnShow, startAppsRefreshMonitor } from "./src/core/search";
import { initDataDirectory, loadPlugins } from "./src/core/plugin_loader";
import { startClipboardMonitor } from "./src/core/clipboard_monitor";
import { closePlugin } from "./src/core/actions";
import { notifyThemeChange } from "./src/core/bridge";
import { requestSearchFocus } from "./src/core/input";
import { setPluginBrowserWindowRenderer } from "./src/core/browser_windows";
import { pluginName } from "./src/core/plugin_loader";
import {
  activePlugin,
  items,
  LAUNCHER_CARD_COLUMNS,
  launcherMode,
  listItems,
  mainWindow,
  pluginHeight,
  query,
  recentExpanded,
  selectedIndex,
} from "./src/core/state";
import { SearchBar } from "./src/ui/SearchBar";
import { ResultList } from "./src/ui/ResultList";
import { PluginPanel } from "./src/ui/PluginPanel";
import { ListMode } from "./src/ui/ListMode";
import { PluginBrowserWindow } from "./src/ui/PluginBrowserWindow";
import { invalidateActiveWindow } from "./src/core/active_window";
import { initLauncherHotkey, initSuperPanelHotkey, loadSettings } from "./src/core/settings";
import { initCommandShortcuts } from "./src/core/command_shortcuts";
import { openSettingsWindow, setSettingsWindowRenderer } from "./src/core/settings_window";
import { SettingsWindow } from "./src/ui/SettingsWindow";
import { MainPushHosts } from "./src/ui/MainPushHosts";
import { mainPushItems, refreshMainPush } from "./src/core/main_push";
import { SuperPanel } from "./src/ui/SuperPanel";
import {
  openSuperPanel,
  setSuperPanelWindowRenderer,
  superPanelPosition,
  SUPER_PANEL_HEIGHT,
  SUPER_PANEL_WIDTH,
} from "./src/core/super_panel";

const SEARCH_BAR_HEIGHT = 60;
const FOOTER_HEIGHT = 37;
const LIST_ROW_HEIGHT = 59;
const CARD_HEIGHT = 74;
const CARD_GAP = 4;
const SECTION_HEADER_HEIGHT = 30;

initDataDirectory();
loadSettings();
loadPlugins();
startClipboardMonitor();
startAppsRefreshMonitor();

setSettingsWindowRenderer(() =>
  Window.open(() => <SettingsWindow />, {
    id: "settings",
    title: "Mewtools 设置",
    defaultSize: { width: 860, height: 640 },
    defaultPosition: "center",
    frame: "default",
    resizable: true,
    minimizable: true,
    maximizable: false,
    closable: true,
    taskbar: true,
    level: "normal",
    shadow: true,
    closeOnPress: true,
  }),
);

setPluginBrowserWindowRenderer((init) => {
  const options = init.options;
  const width = windowDimension(options.width, 800, 200);
  const height = windowDimension(options.height, 600, 120);
  const x = Number(options.x);
  const y = Number(options.y);
  const hasPosition = Number.isFinite(x) && Number.isFinite(y);
  return Window.open(() => <PluginBrowserWindow init={init} />, {
    id: init.id,
    title: options.title ? String(options.title) : pluginName(init.plugin),
    defaultSize: { width, height },
    defaultPosition: hasPosition ? { x, y } : "center",
    frame: options.frame === false ? "none" : "default",
    transparent: options.transparent === true,
    resizable: options.resizable !== false,
    minimizable: options.minimizable !== false,
    maximizable: options.maximizable !== false,
    closable: options.closable !== false,
    focusable: options.focusable !== false,
    taskbar: options.skipTaskbar !== true,
    level: options.alwaysOnTop ? "floating" : "normal",
    shadow: options.hasShadow !== false,
    closeOnPress: true,
    modal: options.modal === true,
    parent: options.modal === true ? "main" : undefined,
  });
});

function windowDimension(value: unknown, fallback: number, minimum: number): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(minimum, Math.round(number)) : fallback;
}

setSuperPanelWindowRenderer(() =>
  Window.open(() => <SuperPanel />, {
    id: "super-panel",
    title: "Mewtools 超级面板",
    defaultSize: { width: SUPER_PANEL_WIDTH, height: SUPER_PANEL_HEIGHT },
    defaultPosition: superPanelPosition(),
    frame: "none",
    transparent: true,
    shadow: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    closable: true,
    taskbar: false,
    level: "floating",
    workspaces: "all",
    closeOnBlur: true,
    closeOnEscape: true,
    closeOnPress: true,
  }),
);

void initLauncherHotkey(showLauncher);
void initSuperPanelHotkey(() => void openSuperPanel());
void initCommandShortcuts();

let lastLauncherKey = "";

effect(() => {
  const mode = launcherMode();
  const text = query();
  const pushed = mainPushItems();
  const key = `${mode}\u0000${text}`;
  if (mode === "launcher") {
    const base = filterItems(text);
    const combined =
      pushed.length > 0
        ? [...base.slice(0, 12), ...pushed, ...base.slice(12)]
        : base;
    items.set(combined.slice(0, 80));
  } else {
    items.set([]);
  }
  if (key !== lastLauncherKey) {
    lastLauncherKey = key;
    selectedIndex.set(0);
  }
});

effect(() => {
  const mode = launcherMode();
  const text = query();
  void refreshMainPush(mode === "launcher" ? text : "");
});

effect(() => {
  const height = launcherMode() === "webview" ? pluginHeight() + 61 : launcherHeight();
  mainWindow()?.setBounds({ size: { width: 720, height } });
});

function launcherHeight(): number {
  if (launcherMode() === "list") {
    const rows = Math.max(1, Math.min(listItems().length, 7));
    return clampHeight(SEARCH_BAR_HEIGHT + FOOTER_HEIGHT + 6 + rows * LIST_ROW_HEIGHT);
  }
  const list = items().slice(0, 80);
  if (list.length === 0) return SEARCH_BAR_HEIGHT + FOOTER_HEIGHT + 160;
  let content = 6;
  let index = 0;
  while (index < list.length) {
    const section = list[index].section;
    let count = 1;
    while (index + count < list.length && list[index + count].section === section) count += 1;
    if (section === "recent" || section === "plugins") {
      const rows = Math.ceil(count / LAUNCHER_CARD_COLUMNS);
      content += SECTION_HEADER_HEIGHT + rows * CARD_HEIGHT + Math.max(0, rows - 1) * CARD_GAP;
    } else {
      if (section) content += SECTION_HEADER_HEIGHT;
      content += count * LIST_ROW_HEIGHT;
    }
    index += count;
  }
  return clampHeight(SEARCH_BAR_HEIGHT + FOOTER_HEIGHT + content);
}

function clampHeight(height: number): number {
  return Math.max(220, Math.min(520, height));
}

effect(() => {
  const dark = colorScheme() === "dark";
  // Track both appearance and accent changes so open plugins update live.
  colors.primary();
  if (activePlugin()) notifyThemeChange(dark);
});

let hasBeenFocused = false;
let hideTimer: ReturnType<typeof setTimeout> | null = null;
let disposeTimer: ReturnType<typeof setTimeout> | null = null;

function clearWindowTimers(): void {
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
  if (disposeTimer) {
    clearTimeout(disposeTimer);
    disposeTimer = null;
  }
}

function showLauncher(): void {
  const window = mainWindow();
  if (!window) return;
  clearWindowTimers();
  refreshAppsOnShow();
  invalidateActiveWindow();
  if (launcherMode() === "launcher") {
    query.set("");
    recentExpanded.set(false);
    selectedIndex.set(0);
  }
  window.show();
  window.focus();
  requestSearchFocus();
}

function handleFocusChange(focused: boolean): void {
  const target = mainWindow();
  if (focused) {
    hasBeenFocused = true;
    clearWindowTimers();
    refreshAppsOnShow();
    return;
  }
  if (!hasBeenFocused || !target) return;
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    hideTimer = null;
    if (target.state()?.focused === true) return;
    target.hide();
    if (disposeTimer) clearTimeout(disposeTimer);
    disposeTimer = setTimeout(() => {
      disposeTimer = null;
      if (launcherMode() !== "launcher") closePlugin();
    }, 30_000);
  }, 120);
}

function App() {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.windowBg(),
        backgroundImage: colors.windowHighlight(),
        flexDirection: "column",
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.windowBorder(),
        backdropFilter: "blur(24px) saturate(1.35)",
        overflow: "hidden",
      }}
    >
      <SearchBar />
      <View style={{ flex: 1, minHeight: 0 }}>
        <If
          when={launcherMode() === "webview"}
          else={
            <If when={launcherMode() === "list"} else={<ResultList />}>
              <ListMode />
            </If>
          }
        >
          <PluginPanel />
        </If>
      </View>
      <If when={launcherMode() !== "webview"}>
        <Footer />
      </If>
      <MainPushHosts />
    </View>
  );
}

function KeyHint(props: { keys: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      <View
        style={{
          paddingHorizontal: 6,
          paddingVertical: 2,
          borderRadius: 5,
          backgroundColor: colors.controlBg(),
          borderWidth: 1,
          borderColor: colors.controlBorder(),
        }}
      >
        <Text style={{ fontSize: 10, fontWeight: "600", color: colors.secondary() }}>
          {props.keys}
        </Text>
      </View>
      <Text style={{ fontSize: 11, color: colors.muted() }}>{props.label}</Text>
    </View>
  );
}

function Footer() {
  return (
    <View
      style={{
        height: 36,
        paddingHorizontal: 16,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        borderTopWidth: 1,
        borderTopColor: colors.divider(),
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary() }} />
        <Text style={{ fontSize: 11, fontWeight: "500", color: colors.secondary() }}>
          Mewtools
        </Text>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <KeyHint keys="↑ ↓" label="选择" />
        <If when={launcherMode() === "launcher"} else={<KeyHint keys="esc" label="返回" />}>
          <KeyHint keys="↵" label="打开" />
          <KeyHint keys="esc" label="隐藏" />
        </If>
      </View>
    </View>
  );
}

mount(() => (
  <>
    <Window
      id="main"
      title="Mewtools"
      defaultSize={{ width: 720, height: 520 }}
      defaultPosition="center"
      frame="none"
      transparent
      shadow
      level="floating"
      taskbar={false}
      resizable={false}
      closeOnBlur={false}
      closeOnEscape={false}
      onFocusChange={(event) => handleFocusChange(event.focused)}
      ref={(window) => mainWindow.set(window)}
    >
      {App}
    </Window>
    <LauncherTray />
  </>
));

function LauncherTray() {
  Tray.set({
    icon: trayIcon,
    tooltip: "Mewtools",
    onClick: () => showLauncher(),
    menu: [
      { label: "打开 Mewtools", onSelect: showLauncher },
      { label: "超级面板", onSelect: () => void openSuperPanel() },
      { type: "separator" },
      { label: "插件管理…", onSelect: () => openSettingsWindow("plugins") },
      { label: "插件市场…", onSelect: () => openSettingsWindow("market") },
      { label: "设置…", onSelect: () => openSettingsWindow("general") },
      { type: "separator" },
      { label: "退出", onSelect: () => Application.quit() },
    ],
  });
  return null;
}
