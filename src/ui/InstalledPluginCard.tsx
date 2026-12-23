import { Text, View } from "nsh";
import { Button } from "nsh/base";
import type { InstalledPlugin } from "../types";
import { colors } from "../core/theme";
import { activePlugin } from "../core/state";
import { isPluginEnabled } from "../core/settings";
import {
  openPluginDirectory,
  stopPlugin,
} from "../core/plugin_admin";
import { pluginIcon } from "../core/plugin_loader";
import {
  findMarketPluginForInstalled,
  hasMarketUpdate,
  marketInstallingPlugin,
} from "../core/plugin_market";
import {
  Badge,
  IconButton,
  PluginActionButton,
  PluginIcon,
  pluginDisplayName,
} from "./PluginUi";
import { showInstalledPlugin } from "./plugin_ui_state";
import {
  openInstalledPlugin,
  updateInstalledPlugin,
} from "./installed_plugins_shared";

export function InstalledPluginCard(props: { plugin: () => InstalledPlugin }) {
  const plugin = () => props.plugin();
  const enabled = () => isPluginEnabled(plugin().id);
  const running = () => activePlugin() === plugin().id;
  const market = () => findMarketPluginForInstalled(plugin());
  const update = () => hasMarketUpdate(plugin());
  const installing = () => marketInstallingPlugin() === (market()?.name || "");

  return (
    <View
      style={{
        paddingHorizontal: 14,
        paddingVertical: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        borderRadius: 12,
        backgroundColor: colors.pluginBg(),
        borderWidth: 1,
        borderColor: colors.controlBorder(),
        boxShadow: colors.cardShadow(),
        opacity: enabled() ? 1 : 0.82,
      }}
      hoverStyle={{
        backgroundColor: colors.controlHover(),
        borderColor: colors.activeBorder(),
      }}
    >
      <Button
        testID={`installed-plugin-${plugin().id}`}
        accessibilityLabel={`${pluginDisplayName(plugin())} 插件详情`}
        onPress={() => showInstalledPlugin(plugin().id)}
        style={{
          flex: 1,
          minWidth: 0,
          padding: 0,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          backgroundColor: "transparent",
        }}
        hoverStyle={{ backgroundColor: "transparent" }}
      >
        <PluginIcon
          src={pluginIcon(plugin())}
          name={pluginDisplayName(plugin())}
          size={42}
          radius={10}
          dimmed={!enabled()}
        />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              flexWrap: "wrap",
            }}
          >
            <Text
              style={{
                fontSize: 16,
                fontWeight: "700",
                color: colors.fg(),
                numberOfLines: 1,
                textOverflow: "ellipsis",
              }}
            >
              {pluginDisplayName(plugin())}
            </Text>
            <Badge label={`v${plugin().manifest.version || "1.0.0"}`} tone="primary" />
            <If when={!enabled()}>
              <Badge label="已禁用" tone="warning" />
            </If>
            <If when={running()}>
              <Badge label="运行中" tone="success" dot pulse />
            </If>
            <If when={update()}>
              <Badge label="可更新" tone="danger" />
            </If>
          </View>
          <Text
            style={{
              fontSize: 13,
              color: colors.secondary(),
              numberOfLines: 1,
              textOverflow: "ellipsis",
            }}
          >
            {plugin().manifest.description || "暂无描述"}
          </Text>
        </View>
      </Button>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
        <If when={update()}>
          <PluginActionButton
            testID={`installed-plugin-update-${plugin().id}`}
            label={installing() ? "更新中" : "更新"}
            tone="primary"
            small
            disabled={!!marketInstallingPlugin() && !installing()}
            onPress={() => {
              const target = market();
              if (target) updateInstalledPlugin(plugin(), target);
            }}
          />
        </If>
        <IconButton
          testID={`installed-plugin-open-${plugin().id}`}
          glyph="▶"
          label="打开插件"
          tone="primary"
          disabled={!enabled()}
          onPress={() => openInstalledPlugin(plugin())}
        />
        <If when={running()}>
          <IconButton
            testID={`installed-plugin-stop-${plugin().id}`}
            glyph="■"
            label="停止运行"
            tone="warning"
            onPress={() => stopPlugin(plugin().id)}
          />
        </If>
        <IconButton
          testID={`installed-plugin-folder-${plugin().id}`}
          glyph="⌂"
          label="打开插件目录"
          onPress={() => openPluginDirectory(plugin().id)}
        />
      </View>
    </View>
  );
}
