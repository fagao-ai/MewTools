import { signal } from "nsh";
import { DocumentStore } from "mewtools-native";
import type { InstalledPlugin, PluginFeature } from "../types";
import { mergeFeatures } from "./features";

const STORAGE_KEY = "features-v1";
const cache = new Map<string, PluginFeature[]>();
export const featuresRevision = signal(0);

function namespace(pluginId: string): string {
  return `plugin/${pluginId}/features`;
}

function validFeature(value: unknown): value is PluginFeature {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.code === "string" &&
    record.code.trim().length > 0 &&
    Array.isArray(record.cmds)
  );
}

function cloneFeatures(features: PluginFeature[]): PluginFeature[] {
  try {
    return JSON.parse(JSON.stringify(features)) as PluginFeature[];
  } catch {
    return [];
  }
}

function loadFromStore(pluginId: string): PluginFeature[] {
  try {
    const raw = DocumentStore.storageGet(namespace(pluginId), STORAGE_KEY);
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(validFeature)
      .map((feature) => ({ ...feature, code: feature.code.trim() }));
  } catch {
    return [];
  }
}

function ensure(pluginId: string): PluginFeature[] {
  const existing = cache.get(pluginId);
  if (existing) return existing;
  const loaded = loadFromStore(pluginId);
  cache.set(pluginId, loaded);
  return loaded;
}

function persist(pluginId: string, features: PluginFeature[]): void {
  try {
    DocumentStore.storagePut(namespace(pluginId), STORAGE_KEY, JSON.stringify(features));
  } catch {
    // Dynamic features are best-effort; keep the in-memory state usable.
  }
  featuresRevision.update((value) => value + 1);
}

export function getDynamicFeatures(pluginId: string, codes?: string[]): PluginFeature[] {
  const list = ensure(pluginId);
  const filtered = Array.isArray(codes)
    ? list.filter((feature) => codes.includes(feature.code))
    : list;
  return cloneFeatures(filtered);
}

export function setDynamicFeature(
  pluginId: string,
  input: unknown,
): { success: boolean; error?: string } {
  if (!validFeature(input)) {
    return { success: false, error: "Invalid feature structure" };
  }
  const feature = JSON.parse(
    JSON.stringify({ ...input, code: input.code.trim() }),
  ) as PluginFeature;
  const list = ensure(pluginId);
  const index = list.findIndex((item) => item.code === feature.code);
  if (index >= 0) list[index] = feature;
  else list.push(feature);
  persist(pluginId, list);
  return { success: true };
}

export function removeDynamicFeature(pluginId: string, code: string): boolean {
  const list = ensure(pluginId);
  const index = list.findIndex((item) => item.code === code);
  if (index < 0) return false;
  list.splice(index, 1);
  persist(pluginId, list);
  return true;
}

export function invalidateDynamicFeatures(pluginId: string): void {
  cache.delete(pluginId);
  featuresRevision.update((value) => value + 1);
}

export function pluginFeatures(plugin: InstalledPlugin): PluginFeature[] {
  return mergeFeatures(plugin.manifest.features || [], ensure(plugin.id));
}
