import { effect, Image, Scroll, signal, Text, View } from "nsh";
import { AlertDialog, Button, Input } from "nsh/base";
import { System } from "mewtools-native";
import { platform } from "os";
import type { AccentColor, AppTheme, InstalledPlugin } from "../types";
import {
  ACCENT_ORDER,
  ACCENT_PALETTES,
  accentSwatch,
  colors,
} from "../core/theme";
import { plugins } from "../core/state";
import {
  applyLauncherHotkey,
  applySuperPanelHotkey,
  DEFAULT_HOTKEY,
  DEFAULT_SUPER_PANEL_HOTKEY,
  hotkeyError,
  refreshLaunchAtLogin,
  setLaunchAtLogin,
  settings,
  superPanelHotkeyError,
  updateSettings,
} from "../core/settings";
import {
  clearPluginData,
  openDataDirectory,
  openPluginDirectory,
  reloadPlugins,
  restoreUninstalledPlugins,
  setPluginEnabled,
  uninstallPlugin,
} from "../core/plugin_admin";
import { isPluginEnabled } from "../core/settings";
import { pluginIcon, pluginName } from "../core/plugin_loader";
import { CommandShortcutsTab } from "./CommandShortcutsTab";
import { Card, PillButton, SectionTitle } from "./SettingsUi";

type SettingsTab = "general" | "shortcuts" | "plugins" | "about";

const activeTab = signal<SettingsTab>("general");
const hotkeyDraft = signal(DEFAULT_HOTKEY);
const hotkeyMessage = signal("");
const superPanelHotkeyDraft = signal(DEFAULT_SUPER_PANEL_HOTKEY);
const superPanelHotkeyMessage = signal("");
const startupMessage = signal("");
const pluginMessage = signal("");
const busyPlugin = signal("");
let initialized = false;

function appInfo(): { appVersion?: string; platform?: string; arch?: string } {
  try {
    return JSON.parse(System.systemInfo()) as {
      appVersion?: string;
      platform?: string;
      arch?: string;
    };
  } catch {
    return {};
  }
}

function displayPlatform(): string {
  const value = platform();
  if (value === "darwin") return "macOS";
  if (value === "win32") return "Windows";
  if (value === "linux") return "Linux";
  return value;
}

function Toggle(props: { value: () => boolean; onPress: () => void; disabled?: boolean }) {
  return (
    <Button
      disabled={props.disabled}
      accessibilityLabel={props.value() ? "已开启" : "已关闭"}
      onPress={props.onPress}
      style={{
        width: 44,
        height: 24,
        borderRadius: 12,
        padding: 2,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: props.value() ? "flex-end" : "flex-start",
        backgroundColor: props.value() ? colors.primary() : colors.controlBg(),
        borderWidth: 1,
        borderColor: props.value() ? colors.activeBorder() : colors.controlBorder(),
        opacity: props.disabled ? 0.5 : 1,
      }}
    >
      <View
        style={{
          width: 18,
          height: 18,
          borderRadius: 9,
          backgroundColor: props.value() ? "#ffffff" : colors.muted(),
        }}
      />
    </Button>
  );
}

function HotkeyCard(props: {
  title: string;
  desc: string;
  placeholder: string;
  example: string;
  value: () => string;
  onChange: (value: string) => void;
  onApply: () => void;
  onReset: () => void;
  message: () => string;
  error: () => string;
}) {
  return (
    <Card>
      <SectionTitle title={props.title} desc={props.desc} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View
          style={{
            flex: 1,
            height: 36,
            paddingHorizontal: 10,
            borderRadius: 8,
            justifyContent: "center",
            backgroundColor: colors.pluginBg(),
            borderWidth: 1,
            borderColor: colors.controlBorder(),
          }}
        >
          <Input
            value={props.value()}
            placeholder={props.placeholder}
            onChange={(event) => props.onChange(event.value)}
            onSubmit={props.onApply}
            style={{
              height: 32,
              fontSize: 13,
              color: colors.fg(),
              backgroundColor: "transparent",
              placeholderColor: colors.muted(),
            }}
          />
        </View>
        <PillButton label="应用" tone="primary" onPress={props.onApply} />
        <PillButton label="恢复默认" onPress={props.onReset} />
      </View>
      <Text style={{ fontSize: 11, color: colors.muted() }}>{props.example}</Text>
      <If when={props.message() || props.error()}>
        <Text
          style={{
            fontSize: 11,
            fontWeight: "500",
            color: props.message().startsWith("已保存")
              ? colors.primaryText()
              : colors.warning(),
          }}
        >
          {props.message() || props.error()}
        </Text>
      </If>
    </Card>
  );
}

function AppearanceCard() {
  const setTheme = (theme: AppTheme) => updateSettings({ theme });
  const setAccent = (accent: AccentColor) => updateSettings({ accent });
  return (
    <Card>
      <SectionTitle title="外观" desc="选择应用主题与主题色，修改后立即生效。" />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Text style={{ width: 64, fontSize: 12, color: colors.secondary() }}>主题模式</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <PillButton
            label="跟随系统"
            selected={settings().theme === "system"}
            onPress={() => setTheme("system")}
          />
          <PillButton
            label="浅色"
            selected={settings().theme === "light"}
            onPress={() => setTheme("light")}
          />
          <PillButton
            label="深色"
            selected={settings().theme === "dark"}
            onPress={() => setTheme("dark")}
          />
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Text style={{ width: 64, fontSize: 12, color: colors.secondary() }}>主题色</Text>
        <View
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 6,
          }}
        >
          <Each of={ACCENT_ORDER} key={(accent) => accent}>
            {(accent) => {
              const selected = () => settings().accent === accent();
              return (
                <Button
                  selected={selected()}
                  accessibilityLabel={`主题色：${ACCENT_PALETTES[accent()].label}`}
                  onPress={() => setAccent(accent())}
                  style={{
                    paddingHorizontal: 9,
                    paddingVertical: 6,
                    borderRadius: 8,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    backgroundColor: selected() ? colors.primarySoft() : colors.controlBg(),
                    borderWidth: 1,
                    borderColor: selected() ? colors.activeBorder() : colors.controlBorder(),
                  }}
                >
                  <View
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: 6,
                      backgroundColor: accentSwatch(accent()),
                    }}
                  />
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "600",
                      color: selected() ? colors.primaryText() : colors.secondary(),
                    }}
                  >
                    {ACCENT_PALETTES[accent()].label}
                  </Text>
                </Button>
              );
            }}
          </Each>
        </View>
      </View>
      <Text style={{ fontSize: 11, color: colors.muted() }}>
        主题色会应用到启动器、设置窗口和超级面板；插件可通过 isDarkColors() 感知深浅色变化。
      </Text>
    </Card>
  );
}

function GeneralTab() {
  const onApplyHotkey = () => {
    hotkeyMessage.set("");
    void applyLauncherHotkey(hotkeyDraft()).then((result) => {
      if (result.ok) {
        hotkeyDraft.set(result.hotkey);
        hotkeyMessage.set(`已保存：${result.hotkey}`);
      } else {
        hotkeyMessage.set(result.error || "快捷键保存失败");
      }
    });
  };

  const onApplySuperPanelHotkey = () => {
    superPanelHotkeyMessage.set("");
    void applySuperPanelHotkey(superPanelHotkeyDraft()).then((result) => {
      if (result.ok) {
        superPanelHotkeyDraft.set(result.hotkey);
        superPanelHotkeyMessage.set(`已保存：${result.hotkey}`);
      } else {
        superPanelHotkeyMessage.set(result.error || "快捷键保存失败");
      }
    });
  };

  const onToggleStartup = () => {
    startupMessage.set("");
    const next = !settings().launchAtLogin;
    void setLaunchAtLogin(next).then((result) => {
      startupMessage.set(
        result.ok ? (next ? "已开启开机启动" : "已关闭开机启动") : result.error || "设置失败",
      );
    });
  };

  return (
    <View style={{ gap: 12 }}>
      <AppearanceCard />

      <HotkeyCard
        title="全局快捷键"
        desc="用于唤起 Mewtools 启动器，修改后立即生效。"
        placeholder="alt+space"
        example="示例：alt+space、mod+space、ctrl+alt+k（mod 在 macOS 为 Command，其他平台为 Ctrl）"
        value={hotkeyDraft}
        onChange={(value) => hotkeyDraft.set(value)}
        onApply={onApplyHotkey}
        onReset={() => {
          hotkeyDraft.set(DEFAULT_HOTKEY);
          hotkeyMessage.set("");
        }}
        message={hotkeyMessage}
        error={hotkeyError}
      />

      <HotkeyCard
        title="超级面板快捷键"
        desc="呼出上下文指令面板，匹配选中文本、剪贴板与当前窗口。"
        placeholder="alt+shift+space"
        example="示例：alt+shift+space、mod+alt+space（与启动器快捷键冲突时会提示）"
        value={superPanelHotkeyDraft}
        onChange={(value) => superPanelHotkeyDraft.set(value)}
        onApply={onApplySuperPanelHotkey}
        onReset={() => {
          superPanelHotkeyDraft.set(DEFAULT_SUPER_PANEL_HOTKEY);
          superPanelHotkeyMessage.set("");
        }}
        message={superPanelHotkeyMessage}
        error={superPanelHotkeyError}
      />

      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: colors.fg() }}>开机启动</Text>
            <Text style={{ fontSize: 11, color: colors.secondary() }}>
              登录系统后自动在后台运行 Mewtools。
            </Text>
          </View>
          <Toggle value={() => settings().launchAtLogin} onPress={onToggleStartup} />
        </View>
        <If when={startupMessage()}>
          <Text style={{ fontSize: 11, color: colors.secondary() }}>{startupMessage()}</Text>
        </If>
      </Card>

      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: colors.fg() }}>应用数据</Text>
            <Text style={{ fontSize: 11, color: colors.secondary() }}>
              插件数据、历史记录和设置保存在本机数据目录。
            </Text>
          </View>
          <PillButton label="打开数据目录" onPress={openDataDirectory} />
        </View>
      </Card>
    </View>
  );
}

function PluginRow(props: { plugin: () => InstalledPlugin }) {
  const plugin = () => props.plugin();
  const enabled = () => isPluginEnabled(plugin().id);
  const busy = () => busyPlugin() === plugin().id;
  const icon = () => pluginIcon(plugin());

  const onToggle = () => {
    const target = plugin();
    const next = !enabled();
    setPluginEnabled(target.id, next);
    pluginMessage.set(`${next ? "已启用" : "已禁用"}「${pluginName(target)}」`);
  };

  const onClear = () => {
    const target = plugin();
    const name = pluginName(target);
    void AlertDialog.show({
      title: "清理插件数据",
      description: `将清除「${name}」的插件数据、缓存和本地设置，且无法恢复。`,
      actions: [
        { id: "cancel", label: "取消", role: "cancel" },
        { id: "confirm", label: "清理", role: "destructive" },
      ],
      closeOnEscape: true,
    }).then((result) => {
      if (result.action !== "confirm") return;
      busyPlugin.set(target.id);
      clearPluginData(target.id);
      busyPlugin.set("");
      pluginMessage.set(`已清理「${name}」的数据`);
    });
  };

  const onUninstall = () => {
    const target = plugin();
    const name = pluginName(target);
    void AlertDialog.show({
      title: "卸载插件",
      description: `将从本机移除「${name}」，并清理它的本地数据。`,
      actions: [
        { id: "cancel", label: "取消", role: "cancel" },
        { id: "confirm", label: "卸载", role: "destructive" },
      ],
      closeOnEscape: true,
    }).then((result) => {
      if (result.action !== "confirm") return;
      busyPlugin.set(target.id);
      void uninstallPlugin(target.id).then(() => {
        busyPlugin.set("");
        pluginMessage.set(`已卸载「${name}」`);
      });
    });
  };

  return (
    <View
      style={{
        padding: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        borderRadius: 10,
        backgroundColor: colors.pluginBg(),
        borderWidth: 1,
        borderColor: colors.controlBorder(),
        opacity: enabled() ? 1 : 0.72,
      }}
    >
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: 10,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.controlBg(),
          borderWidth: 1,
          borderColor: colors.avatarBorder(),
          overflow: "hidden",
        }}
      >
        <If
          when={icon()}
          else={
            <Text style={{ fontSize: 15, fontWeight: "600", color: colors.primaryText() }}>
              {(pluginName(plugin()) || "?")[0]}
            </Text>
          }
        >
          {(source) => <Image src={source()} style={{ width: 30, height: 30, borderRadius: 7 }} />}
        </If>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <Text style={{ fontSize: 13, fontWeight: "600", color: colors.fg() }}>
            {pluginName(plugin())}
          </Text>
          <View
            style={{
              paddingHorizontal: 6,
              paddingVertical: 2,
              borderRadius: 999,
              backgroundColor: enabled() ? colors.primarySoft() : colors.badgeBg(),
              borderWidth: 1,
              borderColor: enabled() ? colors.activeBorder() : colors.controlBorder(),
            }}
          >
            <Text
              style={{
                fontSize: 9,
                fontWeight: "600",
                color: enabled() ? colors.primaryText() : colors.muted(),
              }}
            >
              {enabled() ? "已启用" : "已禁用"}
            </Text>
          </View>
        </View>
        <Text style={{ fontSize: 11, color: colors.secondary(), numberOfLines: 1, textOverflow: "ellipsis" }}>
          {plugin().manifest.description || plugin().id}
        </Text>
        <Text style={{ fontSize: 10, color: colors.muted() }}>
          {plugin().id} · v{plugin().manifest.version || "1.0.0"}
        </Text>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <PillButton
          label={enabled() ? "禁用" : "启用"}
          tone={enabled() ? "default" : "primary"}
          onPress={onToggle}
          disabled={busy()}
        />
        <PillButton label="清数据" onPress={onClear} disabled={busy()} />
        <PillButton label="目录" onPress={() => openPluginDirectory(plugin().id)} disabled={busy()} />
        <PillButton label="卸载" tone="danger" onPress={onUninstall} disabled={busy()} />
      </View>
    </View>
  );
}

function PluginsTab() {
  const removedCount = () => settings().uninstalledPlugins.length;
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <View style={{ gap: 2 }}>
          <Text style={{ fontSize: 14, fontWeight: "600", color: colors.fg() }}>
            已安装插件（{plugins().length}）
          </Text>
          <Text style={{ fontSize: 11, color: colors.secondary() }}>
            禁用后不会出现在启动器搜索结果中。
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <If when={removedCount() > 0}>
            <PillButton
              label={`恢复自动导入 (${removedCount()})`}
              onPress={() => {
                void restoreUninstalledPlugins().then(() => pluginMessage.set("已恢复自动导入的插件"));
              }}
            />
          </If>
          <PillButton
            label="重新扫描"
            onPress={() => {
              void reloadPlugins().then(() => pluginMessage.set("插件列表已刷新"));
            }}
          />
        </View>
      </View>
      <If when={pluginMessage()}>
        <Text style={{ fontSize: 11, color: colors.secondary() }}>{pluginMessage()}</Text>
      </If>
      <If when={plugins().length === 0}>
        <View
          style={{
            padding: 24,
            alignItems: "center",
            borderRadius: 12,
            backgroundColor: colors.controlBg(),
            borderWidth: 1,
            borderColor: colors.controlBorder(),
          }}
        >
          <Text style={{ fontSize: 13, fontWeight: "500", color: colors.fg() }}>没有已安装的插件</Text>
          <Text style={{ fontSize: 11, color: colors.muted() }}>
            将 ZTools 插件包放入 ~/.ztools/plugins 或 ~/.mewtools/plugins 后重新扫描。
          </Text>
        </View>
      </If>
      <View style={{ gap: 8 }}>
        <Each of={plugins()} key={(plugin) => plugin.id}>
          {(plugin) => <PluginRow plugin={plugin} />}
        </Each>
      </View>
    </View>
  );
}

function AboutTab() {
  const info = appInfo();
  return (
    <View style={{ gap: 12 }}>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 14,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.primarySoft(),
              borderWidth: 1,
              borderColor: colors.activeBorder(),
            }}
          >
            <Text style={{ fontSize: 20, fontWeight: "700", color: colors.primaryText() }}>M</Text>
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ fontSize: 18, fontWeight: "700", color: colors.fg() }}>Mewtools</Text>
            <Text style={{ fontSize: 12, color: colors.secondary() }}>
              基于 Rust 与 nsh 的轻量原生效率启动器
            </Text>
          </View>
        </View>
        <View style={{ gap: 5 }}>
          <Text style={{ fontSize: 12, color: colors.secondary() }}>
            版本：{info.appVersion || "0.1.0"}
          </Text>
          <Text style={{ fontSize: 12, color: colors.secondary() }}>
            平台：{displayPlatform()} · {info.arch || "unknown"}
          </Text>
        </View>
      </Card>
      <Card>
        <SectionTitle title="ZTools 兼容" />
        <Text style={{ fontSize: 12, color: colors.secondary() }}>
          支持 ZTools .asar 导入、preload Sidecar、动态 Feature、窗口命令、超级面板、快捷指令全局快捷键、子窗口与父子 IPC、db / dbStorage / dbCryptoStorage、剪贴板与文件对话框等常用能力。
        </Text>
        <Text style={{ fontSize: 11, color: colors.muted() }}>
          当前未覆盖：zbrowser、runFFmpeg、AI 模型调用、startDrag、中键长按触发超级面板等。
        </Text>
      </Card>
    </View>
  );
}

export function SettingsWindow() {
  effect(() => {
    if (initialized) return;
    initialized = true;
    hotkeyDraft.set(settings().hotkey || DEFAULT_HOTKEY);
    superPanelHotkeyDraft.set(settings().superPanelHotkey || DEFAULT_SUPER_PANEL_HOTKEY);
    void refreshLaunchAtLogin();
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.pluginBg() }}>
      <View
        style={{
          paddingHorizontal: 22,
          paddingTop: 18,
          paddingBottom: 14,
          borderBottomWidth: 1,
          borderBottomColor: colors.divider(),
          gap: 10,
        }}
      >
        <View style={{ gap: 3 }}>
          <Text style={{ fontSize: 20, fontWeight: "700", color: colors.fg(), letterSpacing: -0.3 }}>
            Mewtools 设置
          </Text>
          <Text style={{ fontSize: 12, color: colors.secondary() }}>
            快捷键、快捷指令、插件管理与启动设置
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <PillButton
            label="通用"
            selected={activeTab() === "general"}
            onPress={() => activeTab.set("general")}
          />
          <PillButton
            label="快捷指令"
            selected={activeTab() === "shortcuts"}
            onPress={() => activeTab.set("shortcuts")}
          />
          <PillButton
            label={`插件 (${plugins().length})`}
            selected={activeTab() === "plugins"}
            onPress={() => activeTab.set("plugins")}
          />
          <PillButton
            label="关于"
            selected={activeTab() === "about"}
            onPress={() => activeTab.set("about")}
          />
        </View>
      </View>
      <Scroll
        style={{ flex: 1 }}
        contentStyle={{ padding: 20, paddingBottom: 28 }}
      >
        <If when={activeTab() === "general"}>
          <GeneralTab />
        </If>
        <If when={activeTab() === "shortcuts"}>
          <CommandShortcutsTab />
        </If>
        <If when={activeTab() === "plugins"}>
          <PluginsTab />
        </If>
        <If when={activeTab() === "about"}>
          <AboutTab />
        </If>
      </Scroll>
    </View>
  );
}
