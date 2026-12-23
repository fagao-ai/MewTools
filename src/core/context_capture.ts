import { System } from "mewtools-native";
import { platform } from "os";
import type { ClipboardFile, SuperPanelContext } from "../types";
import { activeWindowInfo } from "./active_window";

const COPY_WAIT_MS = 90;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function clipboardFilesSnapshot(): ClipboardFile[] {
  try {
    const parsed = JSON.parse(System.clipboardFiles()) as unknown;
    return Array.isArray(parsed) ? (parsed as ClipboardFile[]) : [];
  } catch {
    return [];
  }
}

function clipboardImageSnapshot(): string {
  try {
    return System.clipboardImage() || "";
  } catch {
    return "";
  }
}

function sameFiles(left: ClipboardFile[], right: ClipboardFile[]): boolean {
  if (left.length !== right.length) return false;
  return left.every((file, index) => {
    const other = right[index];
    return (
      file.path === other.path &&
      file.isDirectory === other.isDirectory &&
      file.isFile === other.isFile
    );
  });
}

function fallbackContext(
  windowInfo: SuperPanelContext["windowInfo"],
  files: ClipboardFile[],
  text: string,
  image: string,
): SuperPanelContext {
  if (files.length > 0) {
    return { text: "", files, image: null, windowInfo, source: "files" };
  }
  if (image) {
    return { text: "", files: [], image, windowInfo, source: "image" };
  }
  if (text) {
    return { text, files: [], image: null, windowInfo, source: "clipboard" };
  }
  return {
    text: "",
    files: [],
    image: null,
    windowInfo,
    source: windowInfo ? "window" : "none",
  };
}

export async function captureCommandContext(): Promise<SuperPanelContext> {
  const windowInfo = activeWindowInfo(true);
  const beforeFiles = clipboardFilesSnapshot();
  const beforeText = System.clipboardText() || "";
  const beforeImage =
    beforeFiles.length === 0 && !beforeText ? clipboardImageSnapshot() : "";
  try {
    System.simulateKeyboardTap(platform() === "macos" ? "cmd+c" : "ctrl+c");
    await delay(COPY_WAIT_MS);
    const afterFiles = clipboardFilesSnapshot();
    const afterText = System.clipboardText() || "";
    const afterImage =
      afterFiles.length === 0 && !afterText ? clipboardImageSnapshot() : "";
    if (afterFiles.length > 0 && !sameFiles(beforeFiles, afterFiles)) {
      return { text: "", files: afterFiles, image: null, windowInfo, source: "files" };
    }
    if (afterImage && afterImage !== beforeImage) {
      return { text: "", files: [], image: afterImage, windowInfo, source: "image" };
    }
    if (afterText && afterText !== beforeText) {
      return { text: afterText, files: [], image: null, windowInfo, source: "selection" };
    }
  } catch {
    // Simulated copy needs accessibility; fall back to the current clipboard context.
  }
  return fallbackContext(windowInfo, beforeFiles, beforeText, beforeImage);
}

export async function captureContextForCommandType(
  cmdType: string,
): Promise<SuperPanelContext> {
  if (cmdType === "window") {
    const windowInfo = activeWindowInfo(true);
    return {
      text: "",
      files: [],
      image: null,
      windowInfo,
      source: windowInfo ? "window" : "none",
    };
  }
  if (cmdType === "files") {
    const windowInfo = activeWindowInfo(true);
    const files = clipboardFilesSnapshot();
    return {
      text: "",
      files,
      image: null,
      windowInfo,
      source: files.length > 0 ? "files" : "none",
    };
  }
  if (cmdType === "img") {
    const windowInfo = activeWindowInfo(true);
    const image = clipboardImageSnapshot();
    return {
      text: "",
      files: [],
      image: image || null,
      windowInfo,
      source: image ? "image" : "none",
    };
  }
  return captureCommandContext();
}

export function commandPayloadForContext(
  cmdType: string,
  context: SuperPanelContext,
): unknown {
  if (cmdType === "over" || cmdType === "regex") return context.text;
  if (cmdType === "files") {
    return context.files.map((file) => ({
      path: file.path,
      name: file.name,
      isDirectory: file.isDirectory,
      isFile: file.isFile ?? !file.isDirectory,
    }));
  }
  if (cmdType === "img") return context.image || "";
  if (cmdType === "window") return context.windowInfo;
  return "";
}
