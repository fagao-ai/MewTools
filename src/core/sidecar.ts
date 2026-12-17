import { System } from "mewtools-native";
import { activePlugin, activePluginDir } from "./state";
import { findPlugin, pluginPreload } from "./plugin_loader";

export function startSidecarIfNeeded(
  pluginId: string | null = activePlugin(),
  pluginDir: string | null = activePluginDir(),
): boolean {
  if (!pluginId || !pluginDir) return true;
  const plugin = findPlugin(pluginId);
  const preload = plugin ? pluginPreload(plugin) : undefined;
  if (!preload) return true;
  return System.sidecarStart(pluginId, pluginDir, preload);
}

export async function sidecarCall(
  pluginId: string,
  method: string,
  args: unknown[],
): Promise<unknown> {
  const plugin = findPlugin(pluginId);
  startSidecarIfNeeded(pluginId, plugin?.dir ?? activePluginDir());
  const jobId = System.sidecarRequest(pluginId, method, JSON.stringify(args));
  const deadline = Date.now() + 25_000;
  let raw = "";
  while (Date.now() < deadline) {
    raw = System.sidecarPoll(jobId);
    if (raw) break;
    await new Promise<void>((resolve) => setTimeout(resolve, 12));
  }
  if (!raw) throw new Error("sidecar call timed out");
  const response = JSON.parse(raw) as {
    result?: unknown;
    error?: string;
  };
  if (response.error) throw new Error(response.error);
  return response.result ?? null;
}
