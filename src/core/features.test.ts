import { expect, test } from "nsh/test";
import { isFeatureSupported, mergeFeatures } from "./features";

test("feature platform filtering honors string and array forms", () => {
  expect(isFeatureSupported({ code: "a", cmds: ["a"] }, "darwin")).toBe(true);
  expect(isFeatureSupported({ code: "a", cmds: ["a"], platform: "darwin" }, "darwin")).toBe(true);
  expect(isFeatureSupported({ code: "a", cmds: ["a"], platform: "win32" }, "darwin")).toBe(false);
  expect(
    isFeatureSupported({ code: "a", cmds: ["a"], platform: ["linux", "darwin"] }, "darwin"),
  ).toBe(true);
});

test("dynamic features override static features with the same code", () => {
  const merged = mergeFeatures(
    [
      { code: "one", cmds: ["one"], explain: "static" },
      { code: "two", cmds: ["two"], platform: "win32" },
    ],
    [{ code: "one", cmds: ["one-new"], explain: "dynamic" }],
    "darwin",
  );
  expect(merged.length).toBe(1);
  expect(merged[0].explain).toBe("dynamic");
  expect(merged[0].cmds[0]).toBe("one-new");
});
