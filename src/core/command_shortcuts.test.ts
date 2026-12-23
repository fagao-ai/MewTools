import { expect, test } from "nsh/test";
import type {
  CommandShortcut,
  InstalledPlugin,
  PluginFeature,
  SuperPanelContext,
} from "../types";
import { listCommandTargets, validateCommandShortcutHotkey } from "./command_shortcuts";
import { commandPayloadForContext } from "./context_capture";

const plugins: InstalledPlugin[] = [
  { id: "translate", dir: "/p/translate", manifest: { title: "翻译" } },
  { id: "disabled", dir: "/p/disabled", manifest: { title: "禁用插件" } },
];

const features: Record<string, PluginFeature[]> = {
  translate: [
    {
      code: "translate",
      explain: "翻译选中文本",
      cmds: ["翻译", { type: "over", label: "翻译文本" }],
    },
    {
      code: "plain",
      explain: "纯文本指令",
      cmds: ["纯文本"],
    },
    {
      code: "ocr",
      explain: "识别图片文字",
      cmds: [{ type: "img", label: "OCR 识图" }],
    },
  ],
  disabled: [
    {
      code: "hidden",
      explain: "不应出现",
      cmds: ["隐藏指令"],
    },
  ],
};

const featuresFor = (plugin: InstalledPlugin): PluginFeature[] => features[plugin.id] || [];

const existing: CommandShortcut[] = [
  {
    id: "one",
    hotkey: "mod+alt+t",
    pluginId: "translate",
    cmd: "translate",
    cmdType: "over",
    pluginName: "翻译",
    label: "翻译文本",
  },
];

test("command targets prefer context commands and skip disabled plugins", () => {
  const targets = listCommandTargets(
    plugins,
    (pluginId) => pluginId !== "disabled",
    featuresFor,
  );
  expect(targets.length).toBe(3);
  expect(targets[0]).toMatchObject({
    pluginId: "translate",
    cmd: "translate",
    cmdType: "over",
    label: "翻译文本",
    pluginName: "翻译",
    desc: "翻译选中文本",
  });
  expect(targets[1].cmdType).toBe("text");
  expect(targets[1].label).toBe("纯文本");
  expect(targets[2].cmdType).toBe("img");
  expect(targets.some((target) => target.pluginId === "disabled")).toBe(false);
});

test("command shortcut hotkeys reject conflicts and normalize case", () => {
  const options = {
    shortcuts: existing,
    launcherHotkey: "alt+space",
    superPanelHotkey: "alt+shift+space",
  };
  expect(validateCommandShortcutHotkey("", options)).toBe("快捷键不能为空");
  expect(validateCommandShortcutHotkey("Alt+Space", options)).toBe("该快捷键已被启动器占用");
  expect(validateCommandShortcutHotkey("alt+shift+space", options)).toBe(
    "该快捷键已被超级面板占用",
  );
  expect(validateCommandShortcutHotkey("Mod+Alt+T", options)).toBe(
    "该快捷键已被其他快捷指令占用",
  );
  expect(validateCommandShortcutHotkey("mod+alt+t", { ...options, excludeId: "one" })).toBe(null);
  expect(validateCommandShortcutHotkey("mod+alt+y", options)).toBe(null);
});

test("context payloads map to the command type", () => {
  const context: SuperPanelContext = {
    text: "hello",
    files: [{ path: "/tmp/a.txt", name: "a.txt", isDirectory: false, isFile: true }],
    image: "data:image/png;base64,AAA",
    windowInfo: {
      app: "Safari",
      title: "Example",
      bundleId: "com.apple.Safari",
    },
    source: "selection",
  };
  expect(commandPayloadForContext("over", context)).toBe("hello");
  expect(commandPayloadForContext("regex", context)).toBe("hello");
  expect(commandPayloadForContext("img", context)).toBe("data:image/png;base64,AAA");
  expect(commandPayloadForContext("window", context)).toBe(context.windowInfo);
  expect(commandPayloadForContext("text", context)).toBe("");
  const files = commandPayloadForContext("files", context) as Array<{
    path: string;
    name: string;
    isDirectory: boolean;
    isFile: boolean;
  }>;
  expect(files.length).toBe(1);
  expect(files[0].path).toBe("/tmp/a.txt");
  expect(files[0].isFile).toBe(true);
});
