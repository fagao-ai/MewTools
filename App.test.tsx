import { expect, open, test } from "nsh/test";

test("shows the launcher search box", async () => {
  const app = await open(".");
  const texts = app.texts();
  expect(texts.includes("计算器")).toBeTruthy();
  expect(texts.includes("JSON 格式化")).toBeTruthy();
});

test("shows built-in calculator results", async () => {
  const app = await open(".");
  await app.type("id:search-input", "2+3*4");
  expect(app.value("id:search-input")).toBe("2+3*4");
  const texts = app.texts();
  expect(texts.includes("14")).toBeTruthy();
});
