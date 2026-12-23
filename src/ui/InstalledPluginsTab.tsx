import { effect, Text, View } from "nsh";
import { Button, Input, Menu, MenuItem } from "nsh/base";
import { colors } from "../core/theme";
import { settings } from "../core/settings";
import { findPlugin } from "../core/plugin_loader";
import {
  ensureMarketCatalog,
  marketLoading,
} from "../core/plugin_market";
import {
  openPluginsRootDirectory,
  reloadPlugins,
  restoreUninstalledPlugins,
} from "../core/plugin_admin";
import {
  EmptyState,
  NoticeBanner,
} from "./PluginUi";
import { InstalledPluginCard } from "./InstalledPluginCard";
import { InstalledPluginDetail } from "./InstalledPluginDetail";
import {
  INSTALLED_FILTERS,
  countInstalledPlugins,
  filteredInstalledPlugins,
  importLocalPlugin,
  updateAllInstalledPlugins,
} from "./installed_plugins_shared";
import {
  installedMessage,
  installedPluginFilter,
  installedPluginQuery,
  openMarketRoot,
  selectedInstalledPluginId,
} from "./plugin_ui_state";

function menuItemStyle(disabled?: boolean) {
  return {
    width: "100%" as const,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 7,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 8,
    opacity: disabled ? 0.42 : 1,
  };
}

function MenuGlyph(props: { glyph: string }) {
  return (
    <Text
      style={{
        width: 16,
        fontSize: 12,
        fontWeight: "700",
        color: colors.secondary(),
        textAlign: "center",
      }}
    >
      {props.glyph}
    </Text>
  );
}

function MenuLabel(props: { label: string }) {
  return (
    <Text style={{ flex: 1, fontSize: 12, fontWeight: "500", color: colors.fg() }}>
      {props.label}
    </Text>
  );
}

function InstalledToolbar() {
  const removedCount = () => settings().uninstalledPlugins.length;
  const updates = () => countInstalledPlugins("updates");

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        flexWrap: "wrap",
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 3,
          padding: 3,
          borderRadius: 10,
          backgroundColor: colors.controlBg(),
          borderWidth: 1,
          borderColor: colors.controlBorder(),
        }}
      >
        <Each of={INSTALLED_FILTERS} key={(filter) => filter.key}>
          {(filter) => {
            const selected = () => installedPluginFilter() === filter().key;
            const count = () => countInstalledPlugins(filter().key);
            const updateDanger = () => filter().key === "updates" && count() > 0;
            return (
              <Button
                testID={`installed-filter-${filter().key}`}
                selected={selected()}
                onPress={() => {
                  installedPluginFilter.set(filter().key);
                }}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 7,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  backgroundColor: selected() ? colors.pluginBg() : "transparent",
                  borderWidth: 1,
                  borderColor: selected() ? colors.activeBorder() : "transparent",
                  boxShadow: selected() ? colors.cardShadow() : undefined,
                }}
                hoverStyle={{
                  backgroundColor: selected()
                    ? colors.pluginBg()
                    : colors.controlHover(),
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "600",
                    color: selected()
                      ? colors.primaryText()
                      : colors.secondary(),
                  }}
                >
                  {filter().label}
                </Text>
                <View
                  style={{
                    minWidth: 18,
                    paddingHorizontal: 5,
                    paddingVertical: 1,
                    borderRadius: 9,
                    alignItems: "center",
                    backgroundColor: updateDanger()
                      ? colors.dangerSoft()
                      : selected()
                        ? colors.primarySoft()
                        : colors.badgeBg(),
                  }}
                >
                  <Text
                    style={{
                      fontSize: 10,
                      fontWeight: "700",
                      color: updateDanger()
                        ? colors.danger()
                        : selected()
                          ? colors.primaryText()
                          : colors.secondary(),
                    }}
                  >
                    {marketLoading() && filter().key === "updates" ? "…" : count()}
                  </Text>
                </View>
              </Button>
            );
          }}
        </Each>
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View
          style={{
            width: 216,
            height: 34,
            paddingHorizontal: 10,
            borderRadius: 9,
            justifyContent: "center",
            backgroundColor: colors.pluginBg(),
            borderWidth: 1,
            borderColor: colors.controlBorder(),
          }}
        >
          <Input
            testID="installed-plugin-search"
            value={installedPluginQuery()}
            placeholder="搜索已安装插件..."
            onChange={(event) => {
              installedPluginQuery.set(event.value);
            }}
            style={{
              height: 30,
              fontSize: 12,
              color: colors.fg(),
              backgroundColor: "transparent",
              placeholderColor: colors.muted(),
            }}
          />
        </View>
        <Menu
          placement="bottom"
          align="end"
          offset={4}
          popupStyle={{
            minWidth: 210,
            padding: 4,
            gap: 2,
            borderRadius: 10,
            backgroundColor: colors.popoverBg(),
            borderWidth: 1,
            borderColor: colors.controlBorder(),
            boxShadow: colors.popoverShadow(),
          }}
          trigger={
            <View
              testID="installed-plugin-more"
              accessibilityLabel="更多操作"
              style={{
                paddingHorizontal: 9,
                paddingVertical: 5,
                borderRadius: 7,
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                backgroundColor: colors.controlBg(),
                borderWidth: 1,
                borderColor: colors.controlBorder(),
              }}
              hoverStyle={{
                backgroundColor: colors.controlHover(),
                borderColor: colors.activeBorder(),
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: "600", color: colors.secondary() }}>
                更多
              </Text>
              <Text style={{ fontSize: 11, fontWeight: "700", color: colors.secondary() }}>
                ⌄
              </Text>
            </View>
          }
        >
          <MenuItem
            style={menuItemStyle()}
            hoverStyle={{ backgroundColor: colors.controlHover() }}
            onSelect={() => void importLocalPlugin()}
          >
            <MenuGlyph glyph="↓" />
            <MenuLabel label="导入本地插件" />
          </MenuItem>
          <MenuItem
            disabled={updates() === 0 || marketLoading()}
            style={menuItemStyle(updates() === 0 || marketLoading())}
            hoverStyle={{ backgroundColor: colors.controlHover() }}
            onSelect={() => void updateAllInstalledPlugins()}
          >
            <MenuGlyph glyph="↑" />
            <MenuLabel
              label={updates() > 0 ? `全部更新 (${updates()})` : "全部更新"}
            />
          </MenuItem>
          <MenuItem
            style={menuItemStyle()}
            hoverStyle={{ backgroundColor: colors.controlHover() }}
            onSelect={() => {
              void reloadPlugins().then(() => {
                installedMessage.set({ text: "插件列表已刷新", tone: "info" });
              });
            }}
          >
            <MenuGlyph glyph="↻" />
            <MenuLabel label="重新扫描插件" />
          </MenuItem>
          <MenuItem
            style={menuItemStyle()}
            hoverStyle={{ backgroundColor: colors.controlHover() }}
            onSelect={openPluginsRootDirectory}
          >
            <MenuGlyph glyph="⌂" />
            <MenuLabel label="打开插件目录" />
          </MenuItem>
          <If when={removedCount() > 0}>
            <MenuItem
              style={menuItemStyle()}
              hoverStyle={{ backgroundColor: colors.controlHover() }}
              onSelect={() => {
                void restoreUninstalledPlugins().then(() => {
                  installedMessage.set({
                    text: "已恢复自动导入的插件",
                    tone: "ok",
                  });
                });
              }}
            >
              <MenuGlyph glyph="↩" />
              <MenuLabel label={`恢复自动导入 (${removedCount()})`} />
            </MenuItem>
          </If>
          <MenuItem
            disabled={marketLoading()}
            style={menuItemStyle(marketLoading())}
            hoverStyle={{ backgroundColor: colors.controlHover() }}
            onSelect={() => void ensureMarketCatalog(true)}
          >
            <MenuGlyph glyph="⟳" />
            <MenuLabel
              label={marketLoading() ? "正在检测更新…" : "刷新市场更新"}
            />
          </MenuItem>
        </Menu>
      </View>
    </View>
  );
}

function InstalledMessage() {
  return (
    <If when={installedMessage()}>
      {(message) => (
        <NoticeBanner
          text={message().text}
          tone={message().tone}
          onDismiss={() => installedMessage.set(null)}
        />
      )}
    </If>
  );
}

function InstalledPluginList() {
  const list = () => filteredInstalledPlugins();
  const allCount = () => countInstalledPlugins("all");
  const filter = () => installedPluginFilter();

  return (
    <View style={{ gap: 8 }}>
      <If when={allCount() === 0}>
        <EmptyState
          glyph="🧩"
          title="暂无已安装插件"
          desc="从插件市场安装 ZTools 插件，或将 .zpx / .asar 包导入本地。"
          actionLabel="前往插件市场"
          onAction={openMarketRoot}
        />
      </If>
      <If when={allCount() > 0 && list().length === 0}>
        <EmptyState
          glyph={filter() === "updates" ? "✓" : filter() === "running" ? "▶" : "⌕"}
          title={
            filter() === "updates"
              ? marketLoading()
                ? "正在检测更新…"
                : "全部插件均为最新版本"
              : filter() === "running"
                ? "暂无运行中的插件"
                : "未找到匹配的插件"
          }
          desc={
            filter() === "updates"
              ? "有新版本的插件会出现在这里。"
              : filter() === "running"
                ? "从列表中打开插件后会显示在这里。"
                : "尝试使用其他关键词搜索。"
          }
        />
      </If>
      <If when={list().length > 0}>
        <View style={{ gap: 8 }}>
          <Each of={list()} key={(plugin) => plugin.id}>
            {(plugin) => <InstalledPluginCard plugin={plugin} />}
          </Each>
        </View>
      </If>
    </View>
  );
}

export function InstalledPluginsTab() {
  effect(() => {
    const timer = setTimeout(() => {
      void ensureMarketCatalog();
    }, 0);
    return () => clearTimeout(timer);
  });

  const selected = () => {
    const id = selectedInstalledPluginId();
    return id ? findPlugin(id) : undefined;
  };

  return (
    <View style={{ gap: 14 }}>
      <If when={selected()}>
        {(plugin) => <InstalledPluginDetail plugin={plugin} />}
      </If>
      <If when={!selected()}>
        <View style={{ gap: 12 }}>
          <InstalledToolbar />
          <InstalledMessage />
          <InstalledPluginList />
        </View>
      </If>
    </View>
  );
}
