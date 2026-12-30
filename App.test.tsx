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

test("arrow keys move launcher selection one row at a time", async () => {
  const app = await open(".");
  await app.type("id:search-input", "jisuanqi");
  const counter = () => app.texts().find((text) => /^\d+\/\d+$/.test(text));
  const position = () => {
    const match = (counter() ?? "").match(/^(\d+)\/(\d+)$/);
    return match ? { index: Number(match[1]), total: Number(match[2]) } : null;
  };

  const initial = position();
  expect(initial).not.toBeNull();
  await app.keyboard.press("down");
  const afterDown = position();
  expect(afterDown?.index).toBe(
    initial!.index < initial!.total ? initial!.index + 1 : 1,
  );
  await app.keyboard.press("up");
  expect(position()?.index).toBe(initial!.index);
});
