import { Text, View } from "nsh";
import { AlertDialog } from "nsh/base";
import type { MarketCategory, MarketPlugin } from "../types";
import { colors } from "../core/theme";
import {
  comparePluginVersions,
  findInstalledPluginForMarket,
  marketDownloadStates,
  marketNotice,
  openMarketLink,
  openMarketPluginDirectory,
  uninstallMarketPlugin,
} from "../core/plugin_market";
import {
  BackBar,
  Badge,
  InfoGrid,
  InfoTile,
  NoticeBanner,
  PluginActionButton,
  PluginIcon,
  SectionHeader,
  formatPluginCount,
  formatPluginDate,
  formatPluginSize,
} from "./PluginUi";
import { MarketGrid, MarketPluginActionButton } from "./PluginMarketCards";
import {
  marketCategoryKey,
  marketSelectedPluginName,
  showInstalledPlugin,
} from "./plugin_ui_state";

export function MarketCategoryDetail(props: {
  category: () => MarketCategory;
}) {
  const category = () => props.category();
  return (
    <View style={{ gap: 16 }}>
      <If when={marketNotice()}>
        {(notice) => (
          <NoticeBanner
            text={notice().text}
            tone={notice().tone}
            onDismiss={() => marketNotice.set(null)}
          />
        )}
      </If>
      <BackBar
        label="返回插件市场"
        onPress={() => marketCategoryKey.set("")}
      />
      <View
        style={{
          padding: 16,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          borderRadius: 13,
          backgroundColor: colors.pluginBg(),
          borderWidth: 1,
          borderColor: colors.controlBorder(),
          boxShadow: colors.cardShadow(),
        }}
      >
        <PluginIcon
          src={category().icon}
          name={category().title}
          size={44}
          radius={11}
        />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={{ fontSize: 18, fontWeight: "700", color: colors.fg() }}>
              {category().title}
            </Text>
            <Badge label={`${category().plugins.length} 个插件`} tone="primary" />
          </View>
          <Text style={{ fontSize: 12, color: colors.secondary() }}>
            {category().description || "浏览该分类下的全部插件"}
          </Text>
        </View>
      </View>
      <MarketGrid plugins={category().plugins} />
    </View>
  );
}

export function MarketPluginDetail(props: { plugin: () => MarketPlugin }) {
  const plugin = () => props.plugin();
  const installed = () => findInstalledPluginForMarket(plugin());
  const update = () => {
    const local = installed();
    if (!local) return false;
    return comparePluginVersions(local.manifest.version || "0.0.0", plugin().version) < 0;
  };
  const downloadState = () => marketDownloadStates()[plugin().name];
  const sourceLabel = () => {
    if (plugin().sourceLabel) return plugin().sourceLabel;
    if (plugin().sourceType === "closed_source") return "闭源插件";
    if (plugin().sourceType === "open_source") return "开源插件";
    return "ZTools 插件";
  };

  const onUninstall = () => {
    void AlertDialog.show({
      title: "卸载插件",
      description: `将移除「${plugin().title || plugin().name}」，并清理它的本地数据。`,
      actions: [
        { id: "cancel", label: "取消", role: "cancel" },
        { id: "confirm", label: "卸载", role: "destructive" },
      ],
      closeOnEscape: true,
    }).then((result) => {
      if (result.action !== "confirm") return;
      void uninstallMarketPlugin(plugin()).then((outcome) => {
        if (!outcome.ok && outcome.error) {
          marketNotice.set({ text: outcome.error, tone: "error" });
        }
      });
    });
  };

  return (
    <View style={{ gap: 16 }}>
      <If when={marketNotice()}>
        {(notice) => (
          <NoticeBanner
            text={notice().text}
            tone={notice().tone}
            onDismiss={() => marketNotice.set(null)}
          />
        )}
      </If>
      <BackBar
        label="返回插件市场"
        onPress={() => marketSelectedPluginName.set("")}
        trailing={
          <If when={installed()}>
            {(local) => (
              <PluginActionButton
                label="在已安装插件中管理"
                glyph="↗"
                small
                onPress={() => showInstalledPlugin(local().id)}
              />
            )}
          </If>
        }
      />

      <View
        style={{
          padding: 18,
          gap: 14,
          borderRadius: 14,
          backgroundColor: colors.pluginBg(),
          borderWidth: 1,
          borderColor: colors.controlBorder(),
          boxShadow: colors.cardShadow(),
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <PluginIcon
            src={plugin().logo}
            name={plugin().title || plugin().name}
            size={64}
            radius={14}
          />
          <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 7,
                flexWrap: "wrap",
              }}
            >
              <Text style={{ fontSize: 20, fontWeight: "700", color: colors.fg() }}>
                {plugin().title || plugin().name}
              </Text>
              <Badge label={`v${plugin().version}`} tone="primary" />
              <Badge label={sourceLabel()} />
              <If when={installed() && update()}>
                <Badge label="可更新" tone="danger" />
              </If>
              <If when={installed() && !update()}>
                <Badge label="已安装" tone="success" dot />
              </If>
            </View>
            <Text style={{ fontSize: 13, color: colors.secondary() }}>
              {plugin().description || "暂无描述"}
            </Text>
            <Text style={{ fontSize: 11, color: colors.muted() }}>
              {plugin().author || "未知作者"}
              {plugin().categoryTitle ? ` · ${plugin().categoryTitle}` : ""}
            </Text>
          </View>
        </View>

        <If when={!marketNotice() && downloadState()?.status === "error"}>
          <View
            style={{
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 9,
              backgroundColor: colors.dangerSoft(),
              borderWidth: 1,
              borderColor: colors.dangerBorder(),
            }}
          >
            <Text style={{ fontSize: 11, color: colors.danger() }}>
              {downloadState()?.error || "安装失败，请重试"}
            </Text>
          </View>
        </If>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <MarketPluginActionButton plugin={plugin()} />
          <If when={installed()}>
            <PluginActionButton
              label="打开目录"
              glyph="⌂"
              onPress={() => {
                if (!openMarketPluginDirectory(plugin())) {
                  marketNotice.set({ text: "找不到已安装的插件目录", tone: "error" });
                }
              }}
            />
            <PluginActionButton
              label="卸载"
              tone="danger"
              onPress={onUninstall}
            />
          </If>
          <If when={plugin().homepage}>
            <PluginActionButton
              label="项目主页"
              glyph="↗"
              onPress={() => {
                if (!openMarketLink(plugin().homepage)) {
                  marketNotice.set({ text: "无法打开项目主页", tone: "error" });
                }
              }}
            />
          </If>
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <SectionHeader title="插件信息" />
        <InfoGrid>
          <InfoTile label="版本" value={`v${plugin().version}`} />
          <InfoTile label="分类" value={plugin().categoryTitle || "未分类"} />
          <InfoTile label="作者" value={plugin().author || "—"} />
          <InfoTile label="大小" value={formatPluginSize(plugin().size)} />
          <InfoTile label="下载量" value={formatPluginCount(plugin().downloadCount)} />
          <InfoTile label="最近更新" value={formatPluginDate(plugin().updatedAt)} />
          <InfoTile label="发布时间" value={formatPluginDate(plugin().publishedAt)} />
          <InfoTile label="插件标识" value={plugin().name} />
        </InfoGrid>
      </View>

      <View
        style={{
          padding: 12,
          borderRadius: 10,
          backgroundColor: colors.controlBg(),
          borderWidth: 1,
          borderColor: colors.controlBorder(),
        }}
      >
        <Text style={{ fontSize: 11, color: colors.secondary() }}>
          插件由 ZTools 插件市场提供。安装后会保存到本机插件目录，覆盖更新时保留插件数据；禁用、卸载和数据清理可在「已安装插件」中管理。
        </Text>
      </View>
    </View>
  );
}
