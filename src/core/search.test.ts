import { expect, test } from "nsh/test";
import { scoreAppItem } from "./search";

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
});
