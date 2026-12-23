import { expect, test } from "nsh/test";
import type { AccentColor } from "../types";
import { ACCENT_ORDER, ACCENT_PALETTES, accentColorsFor, colors } from "./theme";
import { settings } from "./settings";

test("accent palettes cover all colors with distinct light and dark shades", () => {
  expect(ACCENT_ORDER.length).toBe(6);
  const light = new Set<string>();
  const dark = new Set<string>();
  for (const accent of ACCENT_ORDER) {
    const palette = ACCENT_PALETTES[accent];
    expect(palette.light.primary).toMatch(/^#[0-9a-f]{6}$/);
    expect(palette.dark.primary).toMatch(/^#[0-9a-f]{6}$/);
    expect(accentColorsFor(accent, false)).toBe(palette.light);
    expect(accentColorsFor(accent, true)).toBe(palette.dark);
    light.add(palette.light.primary);
    dark.add(palette.dark.primary);
  }
  expect(light.size).toBe(6);
  expect(dark.size).toBe(6);
  expect(accentColorsFor("unknown" as AccentColor, false).primary).toBe(
    ACCENT_PALETTES.green.light.primary,
  );
});

test("default settings use system theme and green accent", () => {
  expect(settings().theme).toBe("system");
  expect(settings().accent).toBe("green");
  const primary = colors.primary();
  expect([ACCENT_PALETTES.green.light.primary, ACCENT_PALETTES.green.dark.primary]).toContain(
    primary,
  );
});
