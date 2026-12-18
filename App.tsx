import { colorScheme, effect, mount, Text, View } from "nsh";
import { Application, GlobalShortcut, Tray, Window } from "nsh/desktop";
import trayIcon from "./assets/tray.png";
import { colors } from "./src/core/theme";
import { filterItems } from "./src/core/search";
import { loadPlugins } from "./src/core/plugin_loader";
import { startClipboardMonitor } from "./src/core/clipboard_monitor";
import { closePlugin } from "./src/core/actions";
import { notifyThemeChange } from "./src/core/bridge";
import { requestSearchFocus } from "./src/core/input";
import {
  items,
  launcherMode,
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

loadPlugins();
startClipboardMonitor();

void GlobalShortcut.register("alt+space", showLauncher);

effect(() => {
  const mode = launcherMode();
  const text = query();
  if (mode === "launcher") {
    items.set(filterItems(text));
  } else {
    items.set([]);
  }
  selectedIndex.set(0);
});

effect(() => {
  const height = launcherMode() === "webview" ? pluginHeight() + 61 : 520;
  mainWindow()?.setBounds({ size: { width: 720, height } });
});

effect(() => {
  const dark = colorScheme() === "dark";
  if (launcherMode() === "webview") notifyThemeChange(dark);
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
      { type: "separator" },
      { label: "退出", onSelect: () => Application.quit() },
    ],
  });
  return null;
}
