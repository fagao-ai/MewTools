import { System } from "mewtools-native";
import type { ActiveWindowInfo } from "../types";

let cached: ActiveWindowInfo | null = null;
let cachedAt = 0;
const CACHE_TTL_MS = 1200;

export function activeWindowInfo(force = false): ActiveWindowInfo | null {
  const now = Date.now();
  if (!force && cachedAt > 0 && now - cachedAt < CACHE_TTL_MS) return cached;
  cachedAt = now;
  try {
    const raw = System.activeWindow();
    if (!raw) {
      cached = null;
      return cached;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") {
      cached = null;
      return cached;
    }
    const record = parsed as Partial<ActiveWindowInfo>;
    const app = String(record.app || "");
    const title = String(record.title || "");
    if (!app && !title) {
      cached = null;
      return cached;
    }
    cached = {
      app,
      title,
      bundleId: record.bundleId ? String(record.bundleId) : undefined,
      className: record.className ? String(record.className) : undefined,
      pid: typeof record.pid === "number" ? record.pid : undefined,
      x: typeof record.x === "number" ? record.x : undefined,
      y: typeof record.y === "number" ? record.y : undefined,
      width: typeof record.width === "number" ? record.width : undefined,
      height: typeof record.height === "number" ? record.height : undefined,
      isFullscreen: record.isFullscreen === true,
    };
  } catch {
    cached = null;
  }
  return cached;
}

export function invalidateActiveWindow(): void {
  cachedAt = 0;
  cached = null;
}
