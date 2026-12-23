import { expect, open, test } from "nsh/test";

test("settings exposes the command shortcuts tab", async () => {
  const app = await open("../../App.tsx", { platform: "macos" });
  await app.type("id:search-input", "设置");
  await app.submit("id:search-input");
  await app.waitUntil(() => app.windowIds().includes("settings"));
  await app.press("快捷指令");
  await app.waitFor("id:shortcut-hotkey-input");
  expect(app.texts().includes("添加快捷指令")).toBeTruthy();
  await app.type("id:shortcut-filter-input", "JSON");
  await app.waitUntil(() => app.texts().some((text) => text.includes("JSON 格式化")));
});

test("settings exposes appearance controls", async () => {
  const app = await open("../../App.tsx", { platform: "macos" });
  await app.type("id:search-input", "设置");
  await app.submit("id:search-input");
  await app.waitUntil(() => app.windowIds().includes("settings"));
  await app.waitFor("text:外观");
  const texts = app.texts();
  expect(texts.includes("跟随系统")).toBeTruthy();
  expect(texts.includes("浅色")).toBeTruthy();
  expect(texts.includes("深色")).toBeTruthy();
  for (const accent of ["翠绿", "天蓝", "紫罗兰", "暖橙", "朱红", "樱花粉"]) {
    expect(texts.includes(accent)).toBeTruthy();
  }
});
