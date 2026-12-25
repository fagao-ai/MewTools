import { Image, Scroll, signal, Text, View } from "nsh";
import { Input } from "nsh/base";
import { colors } from "../core/theme";
import { plugins } from "../core/state";
import { isPluginEnabled, settings } from "../core/settings";
import { findPlugin } from "../core/plugin_loader";
import {
  addCommandShortcut,
  commandShortcutErrors,
  listCommandTargets,
  removeCommandShortcut,
  type CommandTarget,
} from "../core/command_shortcuts";
import {
  normalizeSearchText,
  scoreDescriptionText,
  scoreSearchText,
} from "../core/pinyin";
import { Card, PillButton, SectionTitle } from "./SettingsUi";

const TYPE_LABELS: Record<string, string> = {
  files: "文件",
  img: "图片",
  regex: "正则",
  over: "文本",
  window: "窗口",
  text: "指令",
};

const shortcutHotkeyDraft = signal("");
const shortcutFilter = signal("");
const shortcutMessage = signal<{ text: string; tone: "ok" | "error" } | null>(null);
const bindingBusy = signal(false);

function filteredTargets(): CommandTarget[] {
  const normalized = normalizeSearchText(shortcutFilter());
  const targets = listCommandTargets();
  if (!normalized) return targets.slice(0, 30);
  return targets
    .map((target, order) => ({
      target,
      order,
      score: Math.max(
        scoreSearchText(target.label, normalized) ?? -Infinity,
        scoreSearchText(target.pluginName, normalized) ?? -Infinity,
        scoreDescriptionText(target.desc, normalized) ?? -Infinity,
        scoreSearchText(target.cmd, normalized, { allowSubsequence: false }) ?? -Infinity,
      ),
    }))
    .filter((entry) => Number.isFinite(entry.score))
    .sort((left, right) => right.score - left.score || left.order - right.order)
    .slice(0, 30)
    .map((entry) => entry.target);
}

function boundHotkeys(target: CommandTarget): string[] {
  return settings()
    .commandShortcuts.filter(
      (shortcut) =>
        shortcut.pluginId === target.pluginId &&
        shortcut.cmd === target.cmd &&
        shortcut.cmdType === target.cmdType,
    )
    .map((shortcut) => shortcut.hotkey);
}

function targetSubtitle(target: CommandTarget): string {
  return target.desc && target.desc !== target.pluginName
    ? `${target.pluginName} · ${target.desc}`
    : target.pluginName;
}

function bindTarget(target: CommandTarget): void {
  if (bindingBusy()) return;
  const hotkey = shortcutHotkeyDraft().trim();
  if (!hotkey) {
    shortcutMessage.set({ text: "请先输入要绑定的快捷键", tone: "error" });
    return;
  }
  bindingBusy.set(true);
  shortcutMessage.set(null);
  void addCommandShortcut({
    hotkey,
    pluginId: target.pluginId,
    cmd: target.cmd,
    cmdType: target.cmdType,
    pluginName: target.pluginName,
    label: target.label,
  }).then((result) => {
    bindingBusy.set(false);
    if (result.ok && result.shortcut) {
      shortcutHotkeyDraft.set("");
      shortcutMessage.set({
        text: `已绑定 ${result.shortcut.hotkey} → ${result.shortcut.label}`,
        tone: "ok",
      });
    } else {
      shortcutMessage.set({
        text: result.error || "绑定失败",
        tone: "error",
      });
    }
  });
}

function BindingsCard() {
  const bindings = () => settings().commandShortcuts;
  return (
    <Card>
      <SectionTitle
        title={`已绑定快捷指令 (${bindings().length})`}
        desc="在任意应用中按下快捷键即可直接进入对应插件。"
      />
      <If when={bindings().length === 0}>
        <View
          style={{
            paddingVertical: 16,
            alignItems: "center",
            gap: 3,
            borderRadius: 10,
            backgroundColor: colors.pluginBg(),
            borderWidth: 1,
            borderColor: colors.controlBorder(),
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: "500", color: colors.secondary() }}>
            还没有绑定快捷指令
          </Text>
          <Text style={{ fontSize: 11, color: colors.muted() }}>
            在下方选择插件指令并绑定全局快捷键
          </Text>
        </View>
      </If>
      <View style={{ gap: 8 }}>
        <Each of={bindings()} key={(shortcut) => shortcut.id}>
          {(shortcut) => {
            const error = () => commandShortcutErrors()[shortcut().id];
            const pluginState = () => {
              const plugin = findPlugin(shortcut().pluginId);
              if (!plugin) return "插件已卸载";
              if (!isPluginEnabled(shortcut().pluginId)) return "插件已禁用";
              return "";
            };
            const onRemove = () => {
              removeCommandShortcut(shortcut().id);
              shortcutMessage.set(null);
            };
            return (
              <View
                style={{
                  padding: 10,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  borderRadius: 10,
                  backgroundColor: colors.pluginBg(),
                  borderWidth: 1,
                  borderColor: colors.controlBorder(),
                }}
              >
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 7,
                    backgroundColor: colors.primarySoft(),
                    borderWidth: 1,
                    borderColor: colors.activeBorder(),
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: "600", color: colors.primaryText() }}>
                    {shortcut().hotkey}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: "600",
                      color: colors.fg(),
                      numberOfLines: 1,
                      textOverflow: "ellipsis",
                    }}
                  >
                    {shortcut().label || shortcut().cmd}
                  </Text>
                  <Text
                    style={{
                      fontSize: 11,
                      color: colors.secondary(),
                      numberOfLines: 1,
                      textOverflow: "ellipsis",
                    }}
                  >
                    {shortcut().pluginName} · {TYPE_LABELS[shortcut().cmdType] || "指令"}
                  </Text>
                  <If when={error()}>
                    <Text style={{ fontSize: 10, color: colors.warning() }}>{error()}</Text>
                  </If>
                  <If when={!error() && pluginState()}>
                    <Text style={{ fontSize: 10, color: colors.warning() }}>
                      {pluginState()}
                    </Text>
                  </If>
                </View>
                <PillButton label="删除" tone="danger" onPress={onRemove} />
              </View>
            );
          }}
        </Each>
      </View>
    </Card>
  );
}

function AddCard() {
  return (
    <Card>
      <SectionTitle
        title="添加快捷指令"
        desc="输入全局快捷键后选择插件指令；上下文指令触发时会自动读取选中文本或剪贴板。"
      />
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
            testID="shortcut-hotkey-input"
            value={shortcutHotkeyDraft()}
            placeholder="快捷键，例如 mod+alt+t"
            onChange={(event) => shortcutHotkeyDraft.set(event.value)}
            style={{
              height: 32,
              fontSize: 13,
              color: colors.fg(),
              backgroundColor: "transparent",
              placeholderColor: colors.muted(),
            }}
          />
        </View>
        <View
          style={{
            flex: 1.2,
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
            testID="shortcut-filter-input"
            value={shortcutFilter()}
            placeholder="搜索插件或指令…"
            onChange={(event) => shortcutFilter.set(event.value)}
            style={{
              height: 32,
              fontSize: 13,
              color: colors.fg(),
              backgroundColor: "transparent",
              placeholderColor: colors.muted(),
            }}
          />
        </View>
      </View>
      <Text style={{ fontSize: 11, color: colors.muted() }}>
        示例：mod+alt+t、ctrl+shift+f、alt+1（mod 在 macOS 为 Command，其他平台为 Ctrl）
      </Text>
      <If when={shortcutMessage()}>
        {(message) => (
          <Text
            style={{
              fontSize: 11,
              fontWeight: "500",
              color: message().tone === "ok" ? colors.primaryText() : colors.warning(),
            }}
          >
            {message().text}
          </Text>
        )}
      </If>
      <If when={plugins().length === 0}>
        <Text style={{ fontSize: 12, color: colors.secondary() }}>
          没有已安装的插件。
        </Text>
      </If>
      <If when={plugins().length > 0 && filteredTargets().length === 0}>
        <Text style={{ fontSize: 12, color: colors.secondary() }}>
          没有匹配的插件指令。
        </Text>
      </If>
      <If when={filteredTargets().length > 0}>
        <Scroll
          style={{ height: Math.min(288, Math.max(58, filteredTargets().length * 56)) }}
          contentStyle={{ gap: 4, paddingRight: 2 }}
        >
          <Each
            of={filteredTargets()}
            key={(target) => `${target.pluginId}:${target.cmd}:${target.cmdType}`}
          >
            {(target) => {
              const hotkeys = () => boundHotkeys(target());
              return (
                <View
                  style={{
                    padding: 9,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                    borderRadius: 9,
                    backgroundColor: colors.pluginBg(),
                    borderWidth: 1,
                    borderColor: colors.controlBorder(),
                  }}
                >
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 8,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: colors.controlBg(),
                      backgroundImage: colors.avatarBg(),
                      borderWidth: 1,
                      borderColor: colors.avatarBorder(),
                      overflow: "hidden",
                    }}
                  >
                    <If
                      when={target().icon}
                      else={
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: "600",
                            color: colors.primaryText(),
                          }}
                        >
                          {(target().label || "?")[0]}
                        </Text>
                      }
                    >
                      {(source) => (
                        <Image
                          src={source()}
                          style={{ width: 26, height: 26, borderRadius: 6 }}
                        />
                      )}
                    </If>
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "600",
                        color: colors.fg(),
                        numberOfLines: 1,
                        textOverflow: "ellipsis",
                      }}
                    >
                      {target().label}
                    </Text>
                    <Text
                      style={{
                        fontSize: 10,
                        color: colors.secondary(),
                        numberOfLines: 1,
                        textOverflow: "ellipsis",
                      }}
                    >
                      {targetSubtitle(target())}
                    </Text>
                  </View>
                  <If when={hotkeys().length > 0}>
                    <View
                      style={{
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                        borderRadius: 6,
                        backgroundColor: colors.primarySoft(),
                        borderWidth: 1,
                        borderColor: colors.activeBorder(),
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 9,
                          fontWeight: "600",
                          color: colors.primaryText(),
                        }}
                      >
                        {hotkeys()[0]}
                      </Text>
                    </View>
                  </If>
                  <View
                    style={{
                      paddingHorizontal: 6,
                      paddingVertical: 2,
                      borderRadius: 999,
                      backgroundColor: colors.badgeBg(),
                      borderWidth: 1,
                      borderColor: colors.controlBorder(),
                    }}
                  >
                    <Text style={{ fontSize: 9, color: colors.secondary() }}>
                      {TYPE_LABELS[target().cmdType] || "指令"}
                    </Text>
                  </View>
                  <PillButton
                    label="绑定"
                    tone="primary"
                    disabled={bindingBusy()}
                    onPress={() => bindTarget(target())}
                  />
                </View>
              );
            }}
          </Each>
        </Scroll>
      </If>
    </Card>
  );
}

export function CommandShortcutsTab() {
  return (
    <View style={{ gap: 12 }}>
      <BindingsCard />
      <AddCard />
    </View>
  );
}
