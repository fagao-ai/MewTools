import { expect, open, test } from "nsh/test";

test("super panel renders, filters, navigates and launches an item", async () => {
  const app = await open("./SuperPanel.fixture.tsx", { platform: "macos" });

  expect(app.windowIds()).toContain("super-panel");
  expect(app.texts().includes("超级面板")).toBeTruthy();
  expect(app.texts().includes("选中文本")).toBeTruthy();
  expect(app.texts().includes("JSON 格式化")).toBeTruthy();
  expect(app.texts().includes("翻译文本")).toBeTruthy();
  expect(app.value("id:super-panel-input")).toBe("");
  expect(app.accessibility("id:super-panel-item-0")?.selected).toBe(true);

  await app.keyboard.press("down");
  expect(app.accessibility("id:super-panel-item-1")?.selected).toBe(true);

  await app.type("id:super-panel-input", "JSON");
  await app.waitUntil(() => app.texts().includes("JSON 格式化"));
  expect(app.texts().includes("翻译文本")).toBe(false);

  await app.clear("id:super-panel-input");
  await app.type("id:super-panel-input", "计算器");
  expect(app.texts().includes("计算器")).toBeTruthy();

  await app.clear("id:super-panel-input");
  await app.type("id:super-panel-input", "JSON");
  await app.submit("id:super-panel-input");
  await app.waitUntil(() => !app.windowIds().includes("super-panel"));
});
