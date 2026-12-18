import type { InstalledPlugin, PluginCommandOption, PluginFeature } from "../types";
import { commandLabel, commandType } from "./command_match";
import { mergeFeatures } from "./features";
import { pluginName } from "./plugin_loader";

export type RedirectPlan =
  | {
      kind: "plugin";
      pluginId: string;
      featureCode: string;
      cmdType: string;
      payload: unknown;
    }
  | { kind: "search"; query: string }
  | { kind: "none" };

function payloadIsEmpty(payload: unknown): boolean {
  if (payload == null) return true;
  if (typeof payload === "string") return payload.trim().length === 0;
  if (Array.isArray(payload)) return payload.length === 0;
  if (typeof payload === "object") return Object.keys(payload as object).length === 0;
  return false;
}

function matchesRedirectCommand(
  command: string | PluginCommandOption,
  emptyPayload: boolean,
): boolean {
  if (emptyPayload) return typeof command === "string";
  if (typeof command === "string") return false;
  return command.type === "regex" || command.type === "over";
}

function unwrapPayload(payload: unknown): unknown {
  if (
    payload &&
    typeof payload === "object" &&
    !Array.isArray(payload) &&
    "data" in (payload as Record<string, unknown>)
  ) {
    return (payload as { data?: unknown }).data;
  }
  return payload;
}

function findFeatureMatch(
  features: PluginFeature[],
  commandName: string,
  emptyPayload: boolean,
): { feature: PluginFeature; command: string | PluginCommandOption } | null {
  for (const feature of features) {
    for (const command of feature.cmds || []) {
      if (commandLabel(command) !== commandName) continue;
      if (!matchesRedirectCommand(command, emptyPayload)) continue;
      return { feature, command };
    }
  }
  return null;
}

export function planRedirect(
  plugins: InstalledPlugin[],
  dynamicFeatures: (pluginId: string) => PluginFeature[],
  label: unknown,
  payload: unknown,
): RedirectPlan {
  const emptyPayload = payloadIsEmpty(payload);
  const payloadData = unwrapPayload(payload);
  const entries = plugins.map((plugin) => ({
    plugin,
    features: mergeFeatures(plugin.manifest.features || [], dynamicFeatures(plugin.id)),
  }));

  if (Array.isArray(label)) {
    const [pluginLabel, commandName] = label.map(String);
    if (!pluginLabel || !commandName) return { kind: "none" };
    const target = entries.find(
      ({ plugin }) =>
        pluginName(plugin) === pluginLabel ||
        plugin.manifest.title === pluginLabel ||
        plugin.manifest.name === pluginLabel ||
        plugin.id === pluginLabel,
    );
    if (!target) return { kind: "none" };
    const found = findFeatureMatch(target.features, commandName, emptyPayload);
    if (!found) return { kind: "none" };
    return {
      kind: "plugin",
      pluginId: target.plugin.id,
      featureCode: found.feature.code,
      cmdType: commandType(found.feature, found.command),
      payload: payloadData,
    };
  }

  const commandName = String(label ?? "");
  if (!commandName) return { kind: "none" };
  const matches: RedirectPlan[] = [];
  for (const entry of entries) {
    const found = findFeatureMatch(entry.features, commandName, emptyPayload);
    if (!found) continue;
    matches.push({
      kind: "plugin",
      pluginId: entry.plugin.id,
      featureCode: found.feature.code,
      cmdType: commandType(found.feature, found.command),
      payload: payloadData,
    });
  }
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) return { kind: "search", query: commandName };
  return { kind: "none" };
}
