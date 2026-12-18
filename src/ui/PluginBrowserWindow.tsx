import { colorScheme, View } from "nsh";
import { PluginWebView } from "mewtools-native";
import { colors } from "../core/theme";
import { handleRpc } from "../core/bridge";
import {
  handleBrowserWindowLoaded,
  type PluginBrowserWindowInit,
} from "../core/browser_windows";

export function PluginBrowserWindow(props: { init: PluginBrowserWindowInit }) {
  const init = props.init;
  const dark = colorScheme() === "dark";
  const backgroundColor =
    init.options.transparent === true
      ? "transparent"
      : typeof init.options.backgroundColor === "string" && init.options.backgroundColor
        ? init.options.backgroundColor
        : colors.pluginBg();

  return (
    <View style={{ flex: 1, backgroundColor }}>
      <PluginWebView
        pluginId={init.pluginId}
        src={init.src}
        dark={dark}
        windowId={init.id}
        windowType="browser"
        webContentsId={init.numericId}
        style={{ flex: 1 }}
        onLoad={() => handleBrowserWindowLoaded(init.id)}
        onMessage={(event) => void handleRpc(event.data)}
      />
    </View>
  );
}
