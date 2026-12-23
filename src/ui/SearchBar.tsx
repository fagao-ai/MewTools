import { effect, keymap, Text, View } from "nsh";
import { Input, Tooltip } from "nsh/base";
import type { SearchItem } from "../types";
import { colors } from "../core/theme";
import { closePlugin, executeItem, handleEscape } from "../core/actions";
import { focusSearchInput, registerSearchInput } from "../core/input";
import { executeListItem, refreshList } from "../core/list";
import { notifyPluginKey, notifySubInput } from "../core/bridge";
import { findPlugin, pluginName } from "../core/plugin_loader";
import { openSettingsWindow } from "../core/settings_window";
import {
  activeCmd,
  activePlugin,
  inputFocusTick,
  items,
  LAUNCHER_CARD_COLUMNS,
  launcherMode,
  listItems,
  query,
  selectedIndex,
  selectedListIndex,
  statusMessage,
  subInput,
  subInputPlaceholder,
  subInputVisible,
} from "../core/state";

effect(() => {
  launcherMode();
  inputFocusTick();
  setTimeout(() => focusSearchInput(), 0);
});

effect(() => {
  const removeVertical = keymap.bind(
    {
      up: () => handleKey({ key: "ArrowUp" }),
      down: () => handleKey({ key: "ArrowDown" }),
    },
    { when: "always", passThrough: true },
  );
  const removeHorizontal = keymap.bind(
    {
      left: () => navigateLauncherItems("ArrowLeft"),
      right: () => navigateLauncherItems("ArrowRight"),
    },
    { when: "always", passThrough: true },
  );
  return () => {
    removeVertical();
    removeHorizontal();
  };
});

function displayPluginName(id: string): string {
  const plugin = findPlugin(id);
  return plugin ? pluginName(plugin) : id;
}

function SearchGlyph() {
  return (
    <View style={{ width: 20, height: 20, alignItems: "center", justifyContent: "center", opacity: 0.8 }}>
      <View
        style={{
          position: "absolute",
          left: 1,
          top: 1,
          width: 12,
          height: 12,
          borderRadius: 6,
          borderWidth: 1.8,
          borderColor: colors.secondary(),
        }}
      />
      <View
        style={{
          position: "absolute",
          right: 1,
          bottom: 2,
          width: 6,
          height: 1.8,
          borderRadius: 1,
          backgroundColor: colors.secondary(),
          rotate: "-45deg",
        }}
      />
    </View>
  );
}

function PluginGridGlyph() {
  return (
    <View
      style={{
        width: 13,
        height: 13,
        flexDirection: "row",
        flexWrap: "wrap",
        columnGap: 3,
        rowGap: 3,
      }}
    >
      <View
        style={{ width: 5, height: 5, borderRadius: 1.5, backgroundColor: colors.secondary() }}
      />
      <View
        style={{ width: 5, height: 5, borderRadius: 1.5, backgroundColor: colors.secondary() }}
      />
      <View
        style={{ width: 5, height: 5, borderRadius: 1.5, backgroundColor: colors.secondary() }}
      />
      <View
        style={{ width: 5, height: 5, borderRadius: 1.5, backgroundColor: colors.secondary() }}
      />
    </View>
  );
}

function SlidersGlyph() {
  return (
    <View style={{ width: 15, height: 13, justifyContent: "space-between" }}>
      <View style={{ height: 3, flexDirection: "row", alignItems: "center" }}>
        <View style={{ width: 6, height: 2, borderRadius: 1, backgroundColor: colors.secondary() }} />
        <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: colors.secondary() }} />
        <View style={{ width: 5, height: 2, borderRadius: 1, backgroundColor: colors.secondary() }} />
      </View>
      <View style={{ height: 3, flexDirection: "row", alignItems: "center" }}>
        <View style={{ width: 8, height: 2, borderRadius: 1, backgroundColor: colors.secondary() }} />
        <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: colors.secondary() }} />
        <View style={{ width: 3, height: 2, borderRadius: 1, backgroundColor: colors.secondary() }} />
      </View>
      <View style={{ height: 3, flexDirection: "row", alignItems: "center" }}>
        <View style={{ width: 3, height: 2, borderRadius: 1, backgroundColor: colors.secondary() }} />
        <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: colors.secondary() }} />
        <View style={{ width: 8, height: 2, borderRadius: 1, backgroundColor: colors.secondary() }} />
      </View>
    </View>
  );
}

function LauncherActions() {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View
        testID="plugin-manager-button"
        accessibilityLabel="打开插件管理"
        tooltip={<HintTooltip label="插件管理" />}
        style={{
          height: 28,
          paddingHorizontal: 9,
          flexDirection: "row",
          alignItems: "center",
          gap: 5,
          borderRadius: 8,
          backgroundColor: colors.controlBg(),
          borderWidth: 1,
          borderColor: colors.controlBorder(),
        }}
        hoverStyle={{ backgroundColor: colors.controlHover(), borderColor: colors.activeBorder() }}
        onPress={() => openSettingsWindow("plugins")}
      >
        <PluginGridGlyph />
        <Text style={{ fontSize: 11, fontWeight: "600", color: colors.secondary() }}>
          插件管理
        </Text>
      </View>
      <View
        testID="settings-button"
        accessibilityLabel="打开设置"
        tooltip={<HintTooltip label="设置" />}
        style={{
          width: 28,
          height: 28,
          borderRadius: 8,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.controlBg(),
          borderWidth: 1,
          borderColor: colors.controlBorder(),
        }}
        hoverStyle={{ backgroundColor: colors.controlHover(), borderColor: colors.activeBorder() }}
        onPress={() => openSettingsWindow("general")}
      >
        <SlidersGlyph />
      </View>
    </View>
  );
}

function HintTooltip(props: { label: string }) {
  return (
    <Tooltip
      style={{
        paddingHorizontal: 7,
        paddingVertical: 4,
        borderRadius: 6,
        backgroundColor: colors.pluginBg(),
        borderWidth: 1,
        borderColor: colors.controlBorder(),
      }}
    >
      <Text style={{ fontSize: 11, color: colors.fg() }}>{props.label}</Text>
    </Tooltip>
  );
}

export function SearchBar() {
  const mode = () => launcherMode();
  const inPlugin = () => mode() !== "launcher";
  const showSubInput = () => mode() === "webview" && subInputVisible();
  const currentValue = () => (showSubInput() ? subInput() : query());

  return (
    <View
      style={{
        paddingHorizontal: 16,
        paddingTop: 13,
        paddingBottom: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 11,
        borderBottomWidth: 1,
        borderBottomColor: colors.divider(),
      }}
    >
      <If when={inPlugin() ? activePlugin() : null}>
        {(pluginId) => (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingLeft: 10,
              paddingRight: 5,
              paddingVertical: 5,
              borderRadius: 10,
              backgroundColor: colors.controlBg(),
              borderWidth: 1,
              borderColor: colors.controlBorder(),
            }}
          >
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: colors.primary(),
              }}
            />
            <Text style={{ fontSize: 12, fontWeight: "500", color: colors.fg() }}>
              {displayPluginName(pluginId())}
            </Text>
            <If when={activeCmd()}>
              {(cmd) => (
                <View
                  style={{
                    paddingHorizontal: 6,
                    paddingVertical: 2,
                    borderRadius: 6,
                    backgroundColor: colors.primarySoft(),
                  }}
                >
                  <Text style={{ fontSize: 10, fontWeight: "600", color: colors.primaryText() }}>
                    {cmd()}
                  </Text>
                </View>
              )}
            </If>
            <View
              style={{
                width: 20,
                height: 20,
                borderRadius: 6,
                alignItems: "center",
                justifyContent: "center",
                marginLeft: 2,
              }}
              onPress={() => closePlugin()}
            >
              <Text style={{ fontSize: 14, color: colors.secondary() }}>×</Text>
            </View>
          </View>
        )}
      </If>
      <If when={!inPlugin()}>
        <SearchGlyph />
      </If>
      <Input
        autoFocus
        testID="search-input"
        ref={(node) => registerSearchInput(node)}
        value={currentValue()}
        placeholder={
          showSubInput()
            ? subInputPlaceholder() || "输入…"
            : mode() === "list"
              ? "输入关键词筛选列表"
              : mode() === "webview"
                ? "输入…"
                : "搜索应用、插件、命令或剪贴板"
        }
        onChange={(event) => {
          const value = event.value;
          if (mode() === "webview") {
            if (showSubInput()) {
              subInput.set(value);
              notifySubInput(value);
            } else {
              query.set(value);
            }
          } else if (mode() === "list") {
            query.set(value);
            void refreshList(value);
          } else {
            query.set(value);
          }
        }}
        onSubmit={() => {
          if (mode() === "webview") {
            notifyPluginKey("Enter");
          } else if (mode() === "list") {
            void executeListItem(selectedListIndex());
          } else {
            executeItem(selectedIndex());
          }
        }}
        onKeyPress={handleKey}
        style={{
          flex: 1,
          height: 34,
          fontSize: 21,
          fontWeight: "400",
          color: colors.fg(),
          backgroundColor: "transparent",
          placeholderColor: colors.muted(),
        }}
      />
      <If when={mode() === "launcher" && items().length > 0}>
        <View
          style={{
            paddingHorizontal: 8,
            paddingVertical: 3,
            borderRadius: 999,
            backgroundColor: colors.controlBg(),
            borderWidth: 1,
            borderColor: colors.controlBorder(),
          }}
        >
          <Text style={{ fontSize: 10, fontWeight: "500", color: colors.secondary() }}>
            {selectedIndex() + 1}/{items().length}
          </Text>
        </View>
      </If>
      <If when={mode() === "list" && listItems().length > 0}>
        <View
          style={{
            paddingHorizontal: 8,
            paddingVertical: 3,
            borderRadius: 999,
            backgroundColor: colors.controlBg(),
            borderWidth: 1,
            borderColor: colors.controlBorder(),
          }}
        >
          <Text style={{ fontSize: 10, fontWeight: "500", color: colors.secondary() }}>
            {selectedListIndex() + 1}/{listItems().length}
          </Text>
        </View>
      </If>
      <If when={mode() !== "webview" ? statusMessage() : null}>
        {(status) => (
          <Text style={{ fontSize: 10, fontWeight: "500", color: colors.warning() }}>
            {status()}
          </Text>
        )}
      </If>
      <If when={mode() === "launcher"}>
        <LauncherActions />
      </If>
    </View>
  );
}

function handleKey(event: { key: string }): void {
  const mode = launcherMode();
  if (event.key === "Escape") {
    handleEscape();
    return;
  }
  if (mode === "list") {
    const count = listItems().length;
    if (event.key === "ArrowDown") selectedListIndex.set(count ? (selectedListIndex() + 1) % count : 0);
    if (event.key === "ArrowUp") selectedListIndex.set(count ? (selectedListIndex() - 1 + count) % count : 0);
    return;
  }
  if (mode === "webview") {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      notifyPluginKey(event.key);
    }
    return;
  }
  navigateLauncherItems(event.key);
}

function navigateLauncherItems(key: string): void {
  const list = items();
  const count = list.length;
  if (!count) return;
  const index = Math.min(selectedIndex(), count - 1);
  const current = list[index];
  const section = current.section;
  const cardSection = section === "recent" || section === "plugins";

  if (cardSection && (key === "ArrowLeft" || key === "ArrowRight")) {
    const start = sectionStart(list, index);
    const column = (index - start) % LAUNCHER_CARD_COLUMNS;
    if (key === "ArrowLeft" && column > 0) selectedIndex.set(index - 1);
    if (
      key === "ArrowRight" &&
      column < LAUNCHER_CARD_COLUMNS - 1 &&
      index + 1 < count &&
      list[index + 1].section === section
    ) {
      selectedIndex.set(index + 1);
    }
    return;
  }

  if (key === "ArrowDown") {
    if (cardSection) {
      const start = sectionStart(list, index);
      const end = sectionEnd(list, index, section);
      if (index + LAUNCHER_CARD_COLUMNS < end) selectedIndex.set(index + LAUNCHER_CARD_COLUMNS);
      else if (end < count) selectedIndex.set(end);
      else selectedIndex.set(index + 1 < count ? index + 1 : 0);
      return;
    }
    selectedIndex.set((index + 1) % count);
    return;
  }

  if (key === "ArrowUp") {
    if (cardSection) {
      const start = sectionStart(list, index);
      if (index - LAUNCHER_CARD_COLUMNS >= start) selectedIndex.set(index - LAUNCHER_CARD_COLUMNS);
      else if (start > 0) selectedIndex.set(start - 1);
      else selectedIndex.set((index - 1 + count) % count);
      return;
    }
    selectedIndex.set((index - 1 + count) % count);
  }
}

function sectionStart(list: SearchItem[], index: number): number {
  const section = list[index].section;
  let start = index;
  while (start > 0 && list[start - 1].section === section) start -= 1;
  return start;
}

function sectionEnd(list: SearchItem[], index: number, section: SearchItem["section"]): number {
  let end = index + 1;
  while (end < list.length && list[end].section === section) end += 1;
  return end;
}
