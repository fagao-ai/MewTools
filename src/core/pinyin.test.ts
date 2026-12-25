import { expect, test } from "nsh/test";
import {
  matchesSearch,
  pinyinInitials,
  scoreDescriptionText,
  scoreSearchText,
} from "./pinyin";

test("pinyin initials match Chinese plugin names", () => {
  expect(pinyinInitials("计算器")).toBe("jsq");
  expect(matchesSearch("计算器", "jsq")).toBe(true);
  expect(matchesSearch("JSON 格式化", "json")).toBe(true);
  expect(matchesSearch("JSON 格式化", "zzz")).toBe(false);
});

test("search scoring prefers exact and prefix matches", () => {
  const exact = scoreSearchText("Json", "json") ?? -Infinity;
  const prefix = scoreSearchText("json-editor", "json") ?? -Infinity;
  const contains = scoreSearchText("xmyjson", "json") ?? -Infinity;
  expect(exact > prefix).toBeTruthy();
  expect(prefix > contains).toBeTruthy();
});

test("search scoring supports full pinyin", () => {
  expect(matchesSearch("计算器", "jisuanqi")).toBe(true);
  expect(matchesSearch("翻译", "fanyi")).toBe(true);
  expect(matchesSearch("JSON 格式化", "geshihua")).toBe(true);
});

test("pinyin-pro readings cover common app names", () => {
  expect(pinyinInitials("活动监视器")).toBe("hdjsq");
  expect(matchesSearch("活动监视器", "huodongjianshiqi")).toBe(true);
  expect(matchesSearch("活动监视器", "huo dong jian shi qi")).toBe(true);
  expect(matchesSearch("活动监视器", "hdjsq")).toBe(true);
  expect(matchesSearch("访达", "fangda")).toBe(true);
  expect(matchesSearch("提醒事项", "tixingshixiang")).toBe(true);
  expect(matchesSearch("绿", "lv")).toBe(true);
  expect(matchesSearch("女", "nv")).toBe(true);
  expect(matchesSearch("〇", "ling")).toBe(true);
});

test("contextual readings handle polyphones like 音乐 / 重庆 / 银行", () => {
  expect(matchesSearch("音乐", "yinyue")).toBe(true);
  expect(matchesSearch("网易云音乐", "wangyiyunyinyue")).toBe(true);
  expect(matchesSearch("重庆", "chongqing")).toBe(true);
  expect(matchesSearch("银行", "yinhang")).toBe(true);
  expect(matchesSearch("长大", "zhangda")).toBe(true);
});

test("secondary polyphone readings rank below primary readings", () => {
  // 「系」可读 xi / ji：截图历史（jt = 截+图首字母）应排在系统工具（系读 ji）之前
  const screenshot = scoreSearchText("截图历史", "jt") ?? -Infinity;
  const systemTools = scoreSearchText("系统工具", "jt") ?? -Infinity;
  expect(screenshot).toBeGreaterThan(systemTools);
  expect(Number.isFinite(systemTools)).toBe(true);
});

test("two-character acronyms rank below literal prefixes", () => {
  const clash = scoreSearchText("Clash", "cl") ?? -Infinity;
  const measure = scoreSearchText("测量", "cl") ?? -Infinity;
  expect(clash).toBeGreaterThan(measure);
});

test("English camelCase, word starts and subsequences match", () => {
  expect(matchesSearch("Visual Studio Code", "vsc")).toBe(true);
  expect(matchesSearch("Google Chrome", "chrome")).toBe(true);
  expect(matchesSearch("Photoshop", "ps")).toBe(true);
  expect(matchesSearch("WeChat", "wc")).toBe(true);
});


test("camelCase boundaries and word starts rank above inner matches", () => {
  const camelExact = scoreSearchText("GoogleChrome", "gc") ?? -Infinity;
  const inner = scoreSearchText("XGoogleChrome", "gc") ?? -Infinity;
  expect(camelExact).toBeGreaterThan(inner);
  expect(camelExact).toBe(700);

  const wordStart = scoreSearchText("GoogleChrome", "chrome") ?? -Infinity;
  const innerOnly = scoreSearchText("XxGooglechrome", "chrome") ?? -Infinity;
  expect(wordStart).toBe(600);
  expect(innerOnly).toBe(300);

  expect(scoreSearchText("WeChat", "wc")).toBe(700);
  expect(matchesSearch("XWeChat", "wc")).toBe(false);
});

test("lowerKeepLength prevents index drift for characters like İ", () => {
  // İ 转小写后是 i + 组合点，UTF-16 长度会变；若用 toLowerCase 结果的下标去切原文，
  // 「aİClash」里的 Clash 词首判断会错位成中间命中（300）而不是原文前缀（600）。
  expect(scoreSearchText("aİClash", "clash")).toBe(600);
});

test("single ASCII queries only match at the start", () => {
  expect(matchesSearch("App", "a")).toBe(true);
  expect(matchesSearch("Google Assistant", "g")).toBe(true);
  expect(matchesSearch("Google Assistant", "a")).toBe(false);
  expect(matchesSearch("Google Assistant", "s")).toBe(false);
});

test("description matching skips word subsequences", () => {
  expect(scoreSearchText("Photoshop plugins", "ps")).not.toBeNull();
  expect(scoreDescriptionText("Photoshop plugins", "ps")).toBeNull();
  expect(scoreDescriptionText("编辑和格式化 JSON", "json")).not.toBeNull();
});
