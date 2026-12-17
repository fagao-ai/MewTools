import { expect, test } from "nsh/test";
import { matchesSearch, pinyinInitials } from "./pinyin";

test("pinyin initials match Chinese plugin names", () => {
  expect(pinyinInitials("计算器")).toBe("jsq");
  expect(matchesSearch("计算器", "jsq")).toBe(true);
  expect(matchesSearch("JSON 格式化", "json")).toBe(true);
  expect(matchesSearch("JSON 格式化", "zzz")).toBe(false);
});
