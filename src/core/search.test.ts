import { expect, test } from "nsh/test";
import type { InstalledPlugin } from "../types";
import { clipboardText, plugins } from "./state";
import { filterItems, scoreAppItem } from "./search";

test("app search matches display names, aliases and pinyin", () => {
  const wechat = {
    id: "app:WeChat",
    name: "微信",
    aliases: ["WeChat"],
    type: "app" as const,
  };
  expect(scoreAppItem(wechat, "wechat")).not.toBeNull();
  expect(scoreAppItem(wechat, "微信")).not.toBeNull();
  expect(scoreAppItem(wechat, "weixin")).not.toBeNull();
  expect(scoreAppItem(wechat, "missing")).toBeNull();

  const terminal = {
    id: "app:Terminal",
    name: "终端",
    aliases: ["Terminal"],
    type: "app" as const,
  };
  expect(scoreAppItem(terminal, "terminal")).not.toBeNull();
  expect(scoreAppItem(terminal, "zhongduan")).not.toBeNull();

  const monitor = {
    id: "app:ActivityMonitor",
    name: "活动监视器",
    aliases: ["Activity Monitor"],
    type: "app" as const,
  };
  expect(scoreAppItem(monitor, "activity monitor")).not.toBeNull();
  expect(scoreAppItem(monitor, "huodongjianshiqi")).not.toBeNull();
  expect(scoreAppItem(monitor, "hdjsq")).not.toBeNull();
});

test("over commands prefer typed text over clipboard unless the command name is typed", () => {
  const previousPlugins = plugins();
  const previousClipboard = clipboardText();
  const translatePlugin: InstalledPlugin = {
    id: "easy-translate",
    dir: "/tmp/easy-translate",
    manifest: {
      pluginName: "易翻翻译",
      title: "易翻翻译",
      name: "easy-translate",
      version: "3.26.5",
      main: "index.html",
      features: [
        {
          code: "anyword__fanyi",
          explain: "翻译文本",
          cmds: [
            "翻译",
            { type: "over", label: "翻译", minLength: 1, maxLength: 6000 },
            "fjyi",
            { type: "over", label: "fjyi", minLength: 1, maxLength: 6000 },
          ],
        },
      ],
    },
  };
  try {
    plugins.set([translatePlugin]);
    clipboardText.set('{"a": 1}');

    const typed = filterItems("你好").find(
      (item) => item.pluginId === "easy-translate" && item.cmdType === "over",
    );
    expect(typed?.payload).toBe("你好");

    const commandName = filterItems("翻译").find(
      (item) =>
        item.pluginId === "easy-translate" &&
        item.cmdType === "over" &&
        item.name === "翻译",
    );
    expect(commandName?.payload).toBe('{"a": 1}');
  } finally {
    plugins.set(previousPlugins);
    clipboardText.set(previousClipboard);
  }
});
