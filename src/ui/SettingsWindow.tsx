import { effect, Scroll, signal, Text, View } from "nsh";
import { Button, Input } from "nsh/base";
import { System } from "mewtools-native";
import { platform } from "os";
import type { AccentColor, AppTheme } from "../types";
import {
  ACCENT_ORDER,
  ACCENT_PALETTES,
  accentSwatch,
  colors,
} from "../core/theme";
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
  openDataDirectory,
} from "../core/plugin_admin";
import { CommandShortcutsTab } from "./CommandShortcutsTab";
import { InstalledPluginsTab } from "./InstalledPluginsTab";
import { PluginMarketTab } from "./PluginMarketTab";
import {
  openInstalledPluginsRoot,
  openMarketRoot,
} from "./plugin_ui_state";
import { Card, PillButton, SectionTitle } from "./SettingsUi";
import { settingsTab as activeTab } from "../core/settings_window";

const hotkeyDraft = signal(DEFAULT_HOTKEY);
const hotkeyMessage = signal("");
const superPanelHotkeyDraft = signal(DEFAULT_SUPER_PANEL_HOTKEY);
const superPanelHotkeyMessage = signal("");
const startupMessage = signal("");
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
  if (value === "darwin" || value === "macos") return "macOS";
  if (value === "win32" || value === "windows") return "Windows";
  if (value === "linux") return "Linux";
  return value;
}

function SettingsTabButton(props: {
  label: string;
  glyph: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Button
      testID={props.testID}
      selected={props.selected}
      onPress={props.onPress}
      style={{
        width: "100%",
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 9,
        flexDirection: "row",
        alignItems: "center",
        gap: 9,
        backgroundColor: props.selected ? colors.primarySoft() : "transparent",
        borderWidth: 1,
        borderColor: props.selected ? colors.activeBorder() : "transparent",
      }}
      hoverStyle={{
        backgroundColor: props.selected ? colors.primarySoft() : colors.controlHover(),
      }}
    >
      <Text
        style={{
          width: 18,
          fontSize: 14,
          fontWeight: "600",
          textAlign: "center",
          color: props.selected ? colors.primaryText() : colors.muted(),
        }}
      >
        {props.glyph}
      </Text>
      <Text
        style={{
          flex: 1,
          fontSize: 13,
          fontWeight: props.selected ? "700" : "500",
          color: props.selected ? colors.primaryText() : colors.secondary(),
        }}
      >
        {props.label}
      </Text>
    </Button>
  );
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
          支持 ZTools 插件市场安装与更新、.zpx / .zip / .asar 导入、preload Sidecar、动态 Feature、窗口命令、超级面板、快捷指令全局快捷键、子窗口与父子 IPC、db / dbStorage / dbCryptoStorage、剪贴板与文件对话框等常用能力。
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

  const info = appInfo();

  return (
    <View
      style={{
        flex: 1,
        flexDirection: "row",
        backgroundColor: colors.pluginBg(),
      }}
    >
      <View
        style={{
          width: 204,
          paddingTop: 16,
          paddingBottom: 12,
          backgroundColor: colors.sidebarBg(),
          borderRightWidth: 1,
          borderRightColor: colors.divider(),
        }}
      >
        <View
          style={{
            paddingHorizontal: 16,
            paddingBottom: 14,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
          }}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.primarySoft(),
              borderWidth: 1,
              borderColor: colors.activeBorder(),
            }}
          >
            <Text style={{ fontSize: 16, fontWeight: "800", color: colors.primaryText() }}>
              M
            </Text>
          </View>
          <View style={{ gap: 1 }}>
            <Text style={{ fontSize: 15, fontWeight: "700", color: colors.fg() }}>
              设置
            </Text>
            <Text style={{ fontSize: 10, color: colors.muted() }}>Mewtools</Text>
          </View>
        </View>

        <View
          style={{
            paddingHorizontal: 10,
            gap: 4,
          }}
        >
          <SettingsTabButton
            testID="settings-tab-general"
            glyph="⚙︎"
            label="通用设置"
            selected={activeTab() === "general"}
            onPress={() => activeTab.set("general")}
          />
          <SettingsTabButton
            testID="settings-tab-shortcuts"
            glyph="⌘"
            label="快捷指令"
            selected={activeTab() === "shortcuts"}
            onPress={() => activeTab.set("shortcuts")}
          />
          <SettingsTabButton
            testID="settings-tab-plugins"
            glyph="▦"
            label="已安装插件"
            selected={activeTab() === "plugins"}
            onPress={openInstalledPluginsRoot}
          />
          <SettingsTabButton
            testID="settings-tab-market"
            glyph="◈"
            label="插件市场"
            selected={activeTab() === "market"}
            onPress={openMarketRoot}
          />
          <SettingsTabButton
            testID="settings-tab-about"
            glyph="ⓘ"
            label="关于"
            selected={activeTab() === "about"}
            onPress={() => activeTab.set("about")}
          />
        </View>

        <View style={{ marginTop: "auto", paddingHorizontal: 10 }}>
          <View
            style={{
              paddingHorizontal: 11,
              paddingVertical: 9,
              gap: 2,
              borderRadius: 9,
              backgroundColor: colors.controlBg(),
              borderWidth: 1,
              borderColor: colors.controlBorder(),
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: "600", color: colors.secondary() }}>
              Mewtools {info.appVersion || "0.1.0"}
            </Text>
            <Text style={{ fontSize: 10, color: colors.muted() }}>
              本地插件与设置
            </Text>
          </View>
        </View>
      </View>
      <Scroll
        style={{ flex: 1 }}
        contentStyle={{ padding: 22, paddingBottom: 28 }}
      >
        <If when={activeTab() === "general"}>
          <GeneralTab />
        </If>
        <If when={activeTab() === "shortcuts"}>
          <CommandShortcutsTab />
        </If>
        <If when={activeTab() === "plugins"}>
          <InstalledPluginsTab />
        </If>
        <If when={activeTab() === "market"}>
          <PluginMarketTab />
        </If>
        <If when={activeTab() === "about"}>
          <AboutTab />
        </If>
      </Scroll>
    </View>
  );
}
