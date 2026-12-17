import { effect, Text, View } from "nsh";
import { Input } from "nsh/base";
import { colors } from "../core/theme";
import { closePlugin, executeItem, handleEscape } from "../core/actions";
import { focusSearchInput, registerSearchInput } from "../core/input";
import { executeListItem, refreshList } from "../core/list";
import { notifyPluginKey, notifySubInput } from "../core/bridge";
import { findPlugin, pluginName } from "../core/plugin_loader";
import {
  activeCmd,
  activePlugin,
  inputFocusTick,
  items,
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
  const count = items().length;
  if (event.key === "ArrowDown") selectedIndex.set(count ? (selectedIndex() + 1) % count : 0);
  if (event.key === "ArrowUp") selectedIndex.set(count ? (selectedIndex() - 1 + count) % count : 0);
}
