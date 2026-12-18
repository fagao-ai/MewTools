import { colorScheme } from "nsh";

const isDark = () => colorScheme() === "dark";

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
  activeBg: () => (isDark() ? "rgba(16,185,129,0.14)" : "rgba(5,150,105,0.09)"),
  activeBorder: () => (isDark() ? "rgba(16,185,129,0.4)" : "rgba(5,150,105,0.3)"),
  primary: () => (isDark() ? "#34d399" : "#059669"),
  primarySoft: () => (isDark() ? "rgba(52,211,153,0.16)" : "rgba(5,150,105,0.12)"),
  primaryText: () => (isDark() ? "#a7f3d0" : "#047857"),
  badgeBg: () => (isDark() ? "rgba(255,255,255,0.07)" : "rgba(24,24,27,0.055)"),
  avatarBg: () =>
    isDark()
      ? "linear-gradient(135deg, rgba(52,211,153,0.24) 0%, rgba(96,165,250,0.2) 100%)"
      : "linear-gradient(135deg, rgba(5,150,105,0.14) 0%, rgba(59,130,246,0.12) 100%)",
  avatarBorder: () => (isDark() ? "rgba(255,255,255,0.1)" : "rgba(24,24,27,0.08)"),
  warning: () => (isDark() ? "#fbbf24" : "#d97706"),
};
