import { Text, View } from "nsh";
import type {
  InstalledPlugin,
  PluginCommandOption,
} from "../types";
import { colors } from "../core/theme";
import { activePlugin } from "../core/state";
import { isPluginEnabled } from "../core/settings";
import {
  clearPluginData,
  openPluginDirectory,
  setPluginEnabled,
  stopPlugin,
  uninstallPlugin,
} from "../core/plugin_admin";
import { pluginIcon } from "../core/plugin_loader";
import {
  findMarketPluginForInstalled,
  hasMarketUpdate,
  marketInstallingPlugin,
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
  pluginDisplayName,
} from "./PluginUi";
import {
  installedBusyPluginId,
  installedMessage,
  selectedInstalledPluginId,
  showMarketPlugin,
} from "./plugin_ui_state";
import {
  confirmDialog,
  openInstalledPlugin,
  updateInstalledPlugin,
} from "./installed_plugins_shared";

function commandLabel(command: string | PluginCommandOption): string {
  if (typeof command === "string") return command;
  return command.label || command.type || "指令";
}

export function InstalledPluginDetail(props: { plugin: () => InstalledPlugin }) {
  const plugin = () => props.plugin();
  const enabled = () => isPluginEnabled(plugin().id);
  const running = () => activePlugin() === plugin().id;
  const market = () => findMarketPluginForInstalled(plugin());
  const update = () => hasMarketUpdate(plugin());
  const features = () => plugin().manifest.features || [];
  const busy = () => installedBusyPluginId() === plugin().id;

  const onToggle = () => {
    const next = !enabled();
    setPluginEnabled(plugin().id, next);
    installedMessage.set({
      text: `${next ? "已启用" : "已禁用"}「${pluginDisplayName(plugin())}」`,
      tone: "ok",
    });
  };

  const onClear = () => {
    void confirmDialog({
      title: "清理插件数据",
      description: `将清除「${pluginDisplayName(plugin())}」的插件数据、缓存和本地设置，且无法恢复。`,
      confirmLabel: "清理",
      destructive: true,
    }).then((confirmed) => {
      if (!confirmed) return;
      installedBusyPluginId.set(plugin().id);
      clearPluginData(plugin().id);
      installedBusyPluginId.set("");
      installedMessage.set({
        text: `已清理「${pluginDisplayName(plugin())}」的数据`,
        tone: "ok",
      });
    });
  };

  const onUninstall = () => {
    void confirmDialog({
      title: "卸载插件",
      description: `将从本机移除「${pluginDisplayName(plugin())}」，并清理它的本地数据。`,
      confirmLabel: "卸载",
      destructive: true,
    }).then((confirmed) => {
      if (!confirmed) return;
      installedBusyPluginId.set(plugin().id);
      void uninstallPlugin(plugin().id).then(() => {
        installedBusyPluginId.set("");
        selectedInstalledPluginId.set("");
        installedMessage.set({
          text: `已卸载「${pluginDisplayName(plugin())}」`,
          tone: "ok",
        });
      });
    });
  };

  const onUpdate = () => {
    const target = market();
    if (!target) return;
    void confirmDialog({
      title: "更新插件",
      description: `发现新版本 ${target.version}，当前版本 ${plugin().manifest.version || "1.0.0"}，是否更新？更新会覆盖插件文件并保留插件数据。`,
      confirmLabel: "更新",
    }).then((confirmed) => {
      if (confirmed) updateInstalledPlugin(plugin(), target);
    });
  };

  return (
    <View style={{ gap: 16 }}>
      <If when={installedMessage()}>
        {(message) => (
          <NoticeBanner
            text={message().text}
            tone={message().tone}
            onDismiss={() => installedMessage.set(null)}
          />
        )}
      </If>
      <BackBar
        label="返回插件列表"
        onPress={() => selectedInstalledPluginId.set("")}
        trailing={
          <If when={market()}>
            {(target) => (
              <PluginActionButton
                label="在插件市场查看"
                glyph="↗"
                small
                onPress={() => showMarketPlugin(target().name)}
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
            src={pluginIcon(plugin())}
            name={pluginDisplayName(plugin())}
            size={64}
            radius={14}
            dimmed={!enabled()}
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
                {pluginDisplayName(plugin())}
              </Text>
              <Badge
                label={`v${plugin().manifest.version || "1.0.0"}`}
                tone="primary"
              />
              <If when={!enabled()}>
                <Badge label="已禁用" tone="warning" />
              </If>
              <If when={running()}>
                <Badge label="运行中" tone="success" dot pulse />
              </If>
              <If when={update()}>
                <Badge label={`可更新到 v${market()?.version || ""}`} tone="danger" />
              </If>
            </View>
            <Text style={{ fontSize: 13, color: colors.secondary() }}>
              {plugin().manifest.description || "暂无描述"}
            </Text>
            <Text
              style={{
                fontSize: 11,
                color: colors.muted(),
                numberOfLines: 1,
                textOverflow: "ellipsis",
              }}
            >
              {plugin().id}
              {plugin().manifest.author ? ` · ${plugin().manifest.author}` : ""}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <If when={update()}>
            <PluginActionButton
              label={`更新到 v${market()?.version || ""}`}
              glyph="↑"
              tone="primary"
              disabled={
                busy() ||
                (!!marketInstallingPlugin() &&
                  marketInstallingPlugin() !== market()?.name)
              }
              onPress={onUpdate}
              testID="installed-detail-update"
            />
          </If>
          <PluginActionButton
            label="打开插件"
            glyph="▶"
            tone={update() ? "secondary" : "primary"}
            disabled={!enabled() || busy()}
            onPress={() => openInstalledPlugin(plugin())}
            testID="installed-detail-open"
          />
          <PluginActionButton
            label={enabled() ? "禁用" : "启用"}
            tone={enabled() ? "secondary" : "primary"}
            disabled={busy()}
            onPress={onToggle}
            testID="installed-detail-toggle"
          />
          <If when={running()}>
            <PluginActionButton
              label="停止运行"
              glyph="■"
              tone="warning"
              onPress={() => stopPlugin(plugin().id)}
            />
          </If>
          <PluginActionButton
            label="打开目录"
            glyph="⌂"
            disabled={busy()}
            onPress={() => openPluginDirectory(plugin().id)}
          />
          <PluginActionButton
            label="清理数据"
            disabled={busy()}
            onPress={onClear}
          />
          <PluginActionButton
            label="卸载"
            tone="danger"
            disabled={busy()}
            onPress={onUninstall}
            testID="installed-detail-uninstall"
          />
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <SectionHeader title="插件信息" />
        <InfoGrid>
          <InfoTile label="版本" value={`v${plugin().manifest.version || "1.0.0"}`} />
          <InfoTile
            label="状态"
            value={enabled() ? (running() ? "运行中" : "已启用") : "已禁用"}
          />
          <InfoTile
            label="作者"
            value={plugin().manifest.author || market()?.author || "—"}
          />
          <InfoTile label="插件标识" value={plugin().id} />
          <InfoTile label="分类" value={market()?.categoryTitle || "本地插件"} />
          <InfoTile label="来源" value={market()?.sourceLabel || "本地导入"} />
          <InfoTile label="大小" value={formatPluginSize(market()?.size || 0)} />
          <InfoTile
            label="下载量"
            value={formatPluginCount(market()?.downloadCount || 0)}
          />
          <InfoTile
            label="最近更新"
            value={formatPluginDate(market()?.updatedAt || 0)}
          />
          <InfoTile label="安装目录" value={plugin().dir} />
        </InfoGrid>
      </View>

      <View style={{ gap: 8 }}>
        <SectionHeader
          title={`插件指令 (${features().length})`}
          subtitle="这些指令会出现在启动器和超级面板中。"
        />
        <If when={features().length === 0}>
          <View
            style={{
              padding: 14,
              borderRadius: 10,
              backgroundColor: colors.controlBg(),
              borderWidth: 1,
              borderColor: colors.controlBorder(),
            }}
          >
            <Text style={{ fontSize: 12, color: colors.secondary() }}>
              该插件未声明快捷指令，可直接打开插件使用。
            </Text>
          </View>
        </If>
        <View style={{ gap: 8 }}>
          <Each of={features()} key={(feature) => feature.code}>
            {(feature) => (
              <View
                style={{
                  padding: 12,
                  gap: 8,
                  borderRadius: 10,
                  backgroundColor: colors.pluginBg(),
                  borderWidth: 1,
                  borderColor: colors.controlBorder(),
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: "600", color: colors.fg() }}>
                    {feature().explain || feature().label || feature().code}
                  </Text>
                  <Badge label={feature().type || "text"} />
                </View>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    flexWrap: "wrap",
                  }}
                >
                  <Each
                    of={feature().cmds}
                    key={(command, index) => `${index}-${commandLabel(command)}`}
                  >
                    {(command) => (
                      <View
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 4,
                          borderRadius: 6,
                          backgroundColor: colors.controlBg(),
                          borderWidth: 1,
                          borderColor: colors.controlBorder(),
                        }}
                      >
                        <Text style={{ fontSize: 11, color: colors.secondary() }}>
                          {commandLabel(command())}
                        </Text>
                      </View>
                    )}
                  </Each>
                </View>
              </View>
            )}
          </Each>
        </View>
      </View>
    </View>
  );
}
