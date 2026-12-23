import { signal } from "nsh";
import { Window, type WindowRef } from "nsh/desktop";
import { mainWindow } from "./state";

export type SettingsTab = "general" | "shortcuts" | "plugins" | "market" | "about";

export const settingsTab = signal<SettingsTab>("general");

let renderer: (() => WindowRef) | null = null;

export function setSettingsWindowRenderer(next: () => WindowRef): void {
  renderer = next;
}

export function openSettingsWindow(tab?: SettingsTab): void {
  if (tab) settingsTab.set(tab);
  const existing = Window.get("settings");
  if (existing) {
    existing.show();
    existing.focus();
    return;
  }
  if (!renderer) return;
  mainWindow()?.hide();
  const ref = renderer();
  ref.show();
  ref.focus();
}
