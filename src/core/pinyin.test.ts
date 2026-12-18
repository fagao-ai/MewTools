import { expect, test } from "nsh/test";
import { matchesSearch, pinyinInitials, scoreSearchText } from "./pinyin";

test("pinyin initials match Chinese plugin names", () => {
  expect(pinyinInitials("计算器")).toBe("jsq");
  expect(matchesSearch("计算器", "jsq")).toBe(true);
  expect(matchesSearch("JSON 格式化", "json")).toBe(true);
  expect(matchesSearch("JSON 格式化", "zzz")).toBe(false);
});

test("search scoring prefers exact and prefix matches", () => {
  const exact = scoreSearchText("Json", "json") ?? -Infinity;
  const prefix = scoreSearchText("json-editor", "json") ?? -Infinity;
  const contains = scoreSearchText("my-json", "json") ?? -Infinity;
  expect(exact > prefix).toBeTruthy();
  expect(prefix > contains).toBeTruthy();
});

test("search scoring supports full pinyin", () => {
  expect(matchesSearch("计算器", "jisuanqi")).toBe(true);
  expect(matchesSearch("翻译", "fanyi")).toBe(true);
  expect(matchesSearch("JSON 格式化", "geshihua")).toBe(true);
});
