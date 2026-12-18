import { expect, open, test } from "nsh/test";

test("shows the launcher empty state and search results", async () => {
  const app = await open(".");
  expect(app.texts().includes("暂无最近使用")).toBeTruthy();
  await app.type("id:search-input", "json");
  expect(app.value("id:search-input")).toBe("json");
  expect(app.texts().includes("JSON 格式化")).toBeTruthy();
});

test("shows built-in calculator results", async () => {
  const app = await open(".");
  await app.type("id:search-input", "2+3*4");
  expect(app.value("id:search-input")).toBe("2+3*4");
  const texts = app.texts();
  expect(texts.includes("14")).toBeTruthy();
});

test("shows the settings entry in launcher search", async () => {
  const app = await open(".");
  await app.type("id:search-input", "设置");
  expect(app.texts().includes("Mewtools 设置")).toBeTruthy();
});
