import { Clipboard } from "nsh";
import { System } from "mewtools-native";
import { clipboardFiles, clipboardHistory, clipboardImage, clipboardText } from "./state";
import type { ClipboardFile, ClipboardItem } from "../types";

let lastText = "";
let lastFiles = "[]";
let lastImageReadAt = 0;
let timer: ReturnType<typeof setInterval> | null = null;

async function pollClipboard(): Promise<void> {
  let text = "";
  try {
    text = (await Clipboard.readText()) || "";
    if (text !== lastText) {
      lastText = text;
      clipboardText.set(text);
      if (text) {
        const item: ClipboardItem = { id: `${Date.now()}`, text, ts: Date.now() };
        clipboardHistory.set(
          [item, ...clipboardHistory().filter((candidate) => candidate.text !== text)].slice(0, 50),
        );
      }
    }
  } catch {
    // Clipboard permission or platform failures should not break the launcher.
  }

  let files: ClipboardFile[] = [];
  try {
    const raw = System.clipboardFiles();
    if (raw !== lastFiles) {
      lastFiles = raw;
      const parsed = JSON.parse(raw) as ClipboardFile[];
      clipboardFiles.set(Array.isArray(parsed) ? parsed : []);
    }
    files = clipboardFiles();
  } catch {
    clipboardFiles.set([]);
  }

  if (text || files.length > 0) {
    if (clipboardImage() !== null) clipboardImage.set(null);
    lastImageReadAt = 0;
    return;
  }

  const now = Date.now();
  if (clipboardImage() !== null && now - lastImageReadAt < 2000) return;
  lastImageReadAt = now;
  try {
    clipboardImage.set(System.clipboardImage() || null);
  } catch {
    clipboardImage.set(null);
  }
}

export function startClipboardMonitor(): void {
  if (timer) return;
  void pollClipboard();
  timer = setInterval(() => void pollClipboard(), 1000);
}
