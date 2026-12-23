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
