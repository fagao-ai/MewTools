import { colorScheme } from "nsh";
import type { AccentColor } from "../types";
import { settings } from "./settings";

const isDark = () => colorScheme() === "dark";

export interface AccentShade {
  primary: string;
  rgb: string;
  text: string;
}

export interface AccentPalette {
  label: string;
  light: AccentShade;
  dark: AccentShade;
}

export const ACCENT_ORDER: AccentColor[] = [
  "green",
  "blue",
  "purple",
  "orange",
  "red",
  "pink",
];

export const ACCENT_PALETTES: Record<AccentColor, AccentPalette> = {
  green: {
    label: "翠绿",
    light: { primary: "#059669", rgb: "5, 150, 105", text: "#047857" },
    dark: { primary: "#34d399", rgb: "52, 211, 153", text: "#a7f3d0" },
  },
  blue: {
    label: "天蓝",
    light: { primary: "#0284c7", rgb: "2, 132, 199", text: "#0369a1" },
    dark: { primary: "#38bdf8", rgb: "56, 189, 248", text: "#bae6fd" },
  },
  purple: {
    label: "紫罗兰",
    light: { primary: "#7c3aed", rgb: "124, 58, 237", text: "#6d28d9" },
    dark: { primary: "#a78bfa", rgb: "167, 139, 250", text: "#ddd6fe" },
  },
  orange: {
    label: "暖橙",
    light: { primary: "#ea580c", rgb: "234, 88, 12", text: "#c2410c" },
    dark: { primary: "#fb923c", rgb: "251, 146, 60", text: "#fed7aa" },
  },
  red: {
    label: "朱红",
    light: { primary: "#dc2626", rgb: "220, 38, 38", text: "#b91c1c" },
    dark: { primary: "#f87171", rgb: "248, 113, 113", text: "#fecaca" },
  },
  pink: {
    label: "樱花粉",
    light: { primary: "#db2777", rgb: "219, 39, 119", text: "#be185d" },
    dark: { primary: "#f472b6", rgb: "244, 114, 182", text: "#fbcfe8" },
  },
};

const currentAccent = (): AccentColor => {
  const accent = settings().accent;
  return ACCENT_PALETTES[accent] ? accent : "green";
};

export function accentColorsFor(accent: AccentColor, dark: boolean): AccentShade {
  const palette = ACCENT_PALETTES[accent] || ACCENT_PALETTES.green;
  return dark ? palette.dark : palette.light;
}

export function accentSwatch(accent: AccentColor): string {
  return accentColorsFor(accent, isDark()).primary;
}

const activeShade = (): AccentShade => accentColorsFor(currentAccent(), isDark());

export const colors = {
  windowBg: () => (isDark() ? "rgba(21, 23, 27, 0.88)" : "rgba(255, 255, 255, 0.9)"),
  windowBorder: () => (isDark() ? "rgba(255, 255, 255, 0.12)" : "rgba(24, 24, 27, 0.1)"),
  windowHighlight: () =>
    isDark()
      ? "linear-gradient(180deg, rgba(255,255,255,0.055) 0%, rgba(255,255,255,0) 32%)"
      : "linear-gradient(180deg, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0) 32%)",
  bg: () => (isDark() ? "rgba(21, 23, 27, 0.88)" : "rgba(255, 255, 255, 0.9)"),
  fg: () => (isDark() ? "#f4f4f5" : "#18181b"),
  secondary: () => (isDark() ? "#a1a1aa" : "#71717a"),
  muted: () => (isDark() ? "#71717a" : "#a1a1aa"),
  divider: () => (isDark() ? "rgba(255,255,255,0.08)" : "rgba(24,24,27,0.08)"),
  controlBg: () => (isDark() ? "rgba(255,255,255,0.06)" : "rgba(24,24,27,0.045)"),
  controlBorder: () => (isDark() ? "rgba(255,255,255,0.1)" : "rgba(24,24,27,0.08)"),
  controlHover: () => (isDark() ? "rgba(255,255,255,0.1)" : "rgba(24,24,27,0.07)"),
  pluginBg: () => (isDark() ? "#1e1f23" : "#ffffff"),
  activeBg: () => `rgba(${activeShade().rgb}, ${isDark() ? 0.14 : 0.09})`,
  activeBorder: () => `rgba(${activeShade().rgb}, ${isDark() ? 0.4 : 0.3})`,
  primary: () => activeShade().primary,
  primarySoft: () => `rgba(${activeShade().rgb}, ${isDark() ? 0.16 : 0.12})`,
  primaryText: () => activeShade().text,
  badgeBg: () => (isDark() ? "rgba(255,255,255,0.07)" : "rgba(24,24,27,0.055)"),
  avatarBg: () => {
    const rgb = activeShade().rgb;
    return isDark()
      ? `linear-gradient(135deg, rgba(${rgb},0.24) 0%, rgba(96,165,250,0.2) 100%)`
      : `linear-gradient(135deg, rgba(${rgb},0.14) 0%, rgba(59,130,246,0.12) 100%)`;
  },
  avatarBorder: () => (isDark() ? "rgba(255,255,255,0.1)" : "rgba(24,24,27,0.08)"),
  warning: () => (isDark() ? "#fbbf24" : "#d97706"),
  warningSoft: () =>
    isDark() ? "rgba(251, 191, 36, 0.14)" : "rgba(217, 119, 6, 0.1)",
  warningBorder: () =>
    isDark() ? "rgba(251, 191, 36, 0.35)" : "rgba(217, 119, 6, 0.28)",
  success: () => (isDark() ? "#34d399" : "#059669"),
  successSoft: () =>
    isDark() ? "rgba(52, 211, 153, 0.14)" : "rgba(5, 150, 105, 0.1)",
  successBorder: () =>
    isDark() ? "rgba(52, 211, 153, 0.35)" : "rgba(5, 150, 105, 0.28)",
  danger: () => (isDark() ? "#f87171" : "#dc2626"),
  dangerSoft: () =>
    isDark() ? "rgba(248, 113, 113, 0.14)" : "rgba(220, 38, 38, 0.09)",
  dangerBorder: () =>
    isDark() ? "rgba(248, 113, 113, 0.35)" : "rgba(220, 38, 38, 0.28)",
  cardShadow: () =>
    isDark()
      ? "0 1px 2px rgba(0, 0, 0, 0.28)"
      : "0 1px 3px rgba(24, 24, 27, 0.07)",
  sidebarBg: () => (isDark() ? "#18191d" : "#f6f6f7"),
  popoverBg: () => (isDark() ? "#25262b" : "#ffffff"),
  popoverShadow: () =>
    isDark()
      ? "0 10px 28px rgba(0, 0, 0, 0.45)"
      : "0 10px 28px rgba(24, 24, 27, 0.16)",
};
