import { colorScheme, View } from "nsh";
import { PluginWebView } from "mewtools-native";
import { colors } from "../core/theme";
import { activePlugin, pendingPayload, pluginHeight } from "../core/state";
import {
  handleRpc,
  notifyPluginEnter,
  notifyThemeChange,
} from "../core/bridge";
import { startSidecarIfNeeded } from "../core/sidecar";
import { findPlugin, pluginWebviewSrc } from "../core/plugin_loader";

export function PluginPanel() {
  const pluginId = activePlugin();
  if (!pluginId) return null;
  const plugin = findPlugin(pluginId);
  if (!plugin) return null;
  const src = pluginWebviewSrc(plugin);
  if (!src) return null;
  const dark = colorScheme() === "dark";

  startSidecarIfNeeded(pluginId, plugin.dir);

  return (
    <View style={{ flex: 1, paddingHorizontal: 8, paddingTop: 6, paddingBottom: 8 }}>
      <View
        style={{
          flex: 1,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: colors.controlBorder(),
          backgroundColor: colors.pluginBg(),
          overflow: "hidden",
        }}
      >
        <PluginWebView
          pluginId={pluginId}
          src={src}
          dark={dark}
          windowId="main"
          windowType="main"
          webContentsId={1}
          style={{ flex: 1, height: pluginHeight() - 14 }}
          onLoad={() => {
            notifyPluginEnter(pendingPayload());
            notifyThemeChange(colorScheme() === "dark");
          }}
          onMessage={(event) => void handleRpc(event.data)}
        />
      </View>
    </View>
  );
}
