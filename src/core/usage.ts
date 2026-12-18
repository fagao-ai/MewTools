import { signal } from "nsh";
import { DocumentStore } from "mewtools-native";
import type { SearchItem } from "../types";
import { normalizeSearchText } from "./pinyin";

const NAMESPACE = "launcher";
const STORAGE_KEY = "usage-v1";
const MAX_ENTRIES = 60;
const MAX_PREFERENCES = 100;
export const RECENT_VISIBLE = 18;

interface StoredEntry {
  item: SearchItem;
  lastUsed: number;
  useCount: number;
}

interface UsageState {
  entries: Record<string, StoredEntry>;
  preferences: Record<string, string>;
}

let state: UsageState | null = null;
const revision = signal(0);

function loadState(): UsageState {
  if (state) return state;
  try {
    const raw = DocumentStore.storageGet(NAMESPACE, STORAGE_KEY);
    const parsed = JSON.parse(raw) as Partial<UsageState> | null;
    state = {
      entries: parsed?.entries && typeof parsed.entries === "object" ? parsed.entries : {},
      preferences:
        parsed?.preferences && typeof parsed.preferences === "object" ? parsed.preferences : {},
    };
  } catch {
    state = { entries: {}, preferences: {} };
  }
  return state;
}

function saveState(): void {
  try {
    DocumentStore.storagePut(NAMESPACE, STORAGE_KEY, JSON.stringify(loadState()));
  } catch {
    // Usage history is best-effort and must not block launching items.
  }
}

function recordable(item: SearchItem): boolean {
  if (item.type === "app" || item.type === "plugin") return true;
  return item.type === "command" && (!item.cmdType || item.cmdType === "text");
}

function snapshotItem(item: SearchItem): SearchItem {
  const snapshot: SearchItem = {
    id: item.id,
    name: item.name,
    type: item.type,
  };
  if (item.desc !== undefined) snapshot.desc = item.desc;
  if (item.pluginId !== undefined) snapshot.pluginId = item.pluginId;
  if (item.cmd !== undefined) snapshot.cmd = item.cmd;
  if (item.cmdType !== undefined) snapshot.cmdType = item.cmdType;
  if (item.path !== undefined) snapshot.path = item.path;
  if (item.exec !== undefined) snapshot.exec = item.exec;
  if (item.value !== undefined) snapshot.value = item.value;
  if (typeof item.payload === "string" && item.payload.length <= 2048) {
    snapshot.payload = item.payload;
  } else if (typeof item.payload === "number" || typeof item.payload === "boolean") {
    snapshot.payload = item.payload;
  }
  return snapshot;
}

export function recordUsage(item: SearchItem, queryText: string): void {
  if (!recordable(item)) return;
  const current = loadState();
  const previous = current.entries[item.id];
  current.entries[item.id] = {
    item: snapshotItem(item),
    lastUsed: Date.now(),
    useCount: (previous?.useCount || 0) + 1,
  };

  const normalizedQuery = normalizeSearchText(queryText);
  if (normalizedQuery) {
    delete current.preferences[normalizedQuery];
    current.preferences[normalizedQuery] = item.id;
    const keys = Object.keys(current.preferences);
    for (const key of keys.slice(0, Math.max(0, keys.length - MAX_PREFERENCES))) {
      delete current.preferences[key];
    }
  }

  const ordered = Object.entries(current.entries).sort(
    ([, left], [, right]) => right.lastUsed - left.lastUsed,
  );
  if (ordered.length > MAX_ENTRIES) {
    current.entries = Object.fromEntries(ordered.slice(0, MAX_ENTRIES));
  }
  saveState();
  revision.update((value) => value + 1);
}

export function usageRevision(): number {
  return revision();
}

export function usageStats(
  itemId: string,
  normalizedQuery: string,
): { preferred: boolean; useCount: number } {
  const current = loadState();
  return {
    preferred: !!normalizedQuery && current.preferences[normalizedQuery] === itemId,
    useCount: current.entries[itemId]?.useCount || 0,
  };
}

export function recentItems(limit = 8): SearchItem[] {
  const current = loadState();
  return Object.values(current.entries)
    .sort((left, right) => right.lastUsed - left.lastUsed)
    .slice(0, limit)
    .map((entry) => ({ ...entry.item }));
}

export function removePluginUsage(pluginId: string): void {
  const current = loadState();
  let changed = false;
  for (const [key, entry] of Object.entries(current.entries)) {
    if (entry.item.pluginId === pluginId) {
      delete current.entries[key];
      changed = true;
    }
  }
  for (const [queryKey, itemId] of Object.entries(current.preferences)) {
    if (!current.entries[itemId]) {
      delete current.preferences[queryKey];
      changed = true;
    }
  }
  if (!changed) return;
  saveState();
  revision.update((value) => value + 1);
}
