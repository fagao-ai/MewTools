import { colorScheme, effect, View } from "nsh";
import { PluginWebView } from "mewtools-native";
import type { InstalledPlugin } from "../types";
import { plugins } from "../core/state";
import { featuresRevision, pluginFeatures } from "../core/dynamic_features";
import { pluginWebviewSrc } from "../core/plugin_loader";
import { handleRpc } from "../core/bridge";
import {
  mainPushHostId,
  mainPushWebContentsId,
  markMainPushHostLoaded,
  pluginSupportsMainPush,
  registerMainPushHost,
  unregisterMainPushHost,
} from "../core/main_push";

function MainPushHost(props: { plugin: () => InstalledPlugin }) {
  const plugin = () => props.plugin();
  const src = () => pluginWebviewSrc(plugin()) || "";
  const dark = colorScheme() === "dark";

  effect(() => {
    const pluginId = plugin().id;
    registerMainPushHost(pluginId);
    return () => unregisterMainPushHost(pluginId);
  });

  return (
    <PluginWebView
      pluginId={plugin().id}
      src={src()}
      dark={dark}
      windowId={mainPushHostId(plugin().id)}
      windowType="main"
      webContentsId={mainPushWebContentsId(plugin().id)}
      style={{ width: 1, height: 1, opacity: 0 }}
      onLoad={() => markMainPushHostLoaded(plugin().id)}
      onMessage={(event) => void handleRpc(event.data)}
    />
  );
}

export function MainPushHosts() {
  featuresRevision();
  const candidates = () =>
    plugins().filter((plugin) => {
      if (!pluginSupportsMainPush(plugin)) return false;
      return pluginFeatures(plugin).some((feature) => feature.mainPush === true);
    });

  return (
    <View
      style={{
        position: "absolute",
        left: -10000,
        top: -10000,
        width: 1,
        height: 1,
        opacity: 0,
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      <Each of={candidates()} key={(plugin) => plugin.id}>
        {(plugin) => <MainPushHost plugin={plugin} />}
      </Each>
    </View>
  );
}
