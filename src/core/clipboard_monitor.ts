import { Clipboard } from "nsh";
import { clipboardHistory } from "./state";
import type { ClipboardItem } from "../types";

let lastText = "";
let timer: ReturnType<typeof setInterval> | null = null;

export function startClipboardMonitor(): void {
  if (timer) return;
  timer = setInterval(async () => {
    try {
      const text = await Clipboard.readText();
      if (!text || text === lastText) return;
      lastText = text;
      const item: ClipboardItem = { id: `${Date.now()}`, text, ts: Date.now() };
      clipboardHistory.set([item, ...clipboardHistory()].slice(0, 50));
    } catch {
      // Clipboard permission or platform failures should not break the launcher.
    }
  }, 1000);
}
