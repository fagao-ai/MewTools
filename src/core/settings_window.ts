import { Window, type WindowRef } from "nsh/desktop";
import { mainWindow } from "./state";

let renderer: (() => WindowRef) | null = null;

export function setSettingsWindowRenderer(next: () => WindowRef): void {
  renderer = next;
}

export function openSettingsWindow(): void {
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
