import { platform as nodePlatform } from "os";
import type { PluginFeature } from "../types";

function featurePlatforms(feature: PluginFeature): string[] {
  const raw = feature.platform;
  if (Array.isArray(raw)) {
    return raw.filter((item): item is string => typeof item === "string" && item.length > 0);
  }
  return typeof raw === "string" && raw ? [raw] : [];
}

export function isFeatureSupported(
  feature: PluginFeature,
  currentPlatform = nodePlatform(),
): boolean {
  const platforms = featurePlatforms(feature);
  return platforms.length === 0 || platforms.includes(currentPlatform);
}

export function mergeFeatures(
  staticFeatures: PluginFeature[],
  dynamicFeatures: PluginFeature[],
  currentPlatform = nodePlatform(),
): PluginFeature[] {
  const merged = new Map<string, PluginFeature>();
  for (const feature of staticFeatures) {
    if (!feature || typeof feature.code !== "string" || !feature.code) continue;
    if (!isFeatureSupported(feature, currentPlatform)) continue;
    merged.set(feature.code, feature);
  }
  for (const feature of dynamicFeatures) {
    if (!feature || typeof feature.code !== "string" || !feature.code) continue;
    if (!isFeatureSupported(feature, currentPlatform)) continue;
    merged.set(feature.code, feature);
  }
  return [...merged.values()];
}
