import { invoke } from '@tauri-apps/api/core';
import { listen, UnlistenFn } from '@tauri-apps/api/event';

/**
 * IPC router for communication with backend
 */
export class IPCRouter {
  private eventListeners: Map<string, UnlistenFn> = new Map();

  /**
   * Invoke a plugin command on the backend
   */
  async invokePlugin<T = any>(
    pluginId: string,
    command: string,
    args?: any
  ): Promise<T> {
    try {
      const response = await invoke<{ success: boolean; data?: T; error?: string }>(
        'plugin_execute',
        {
          request: {
            plugin_id: pluginId,
            command,
            args,
          },
        }
      );

      if (!response.success) {
        throw new Error(response.error || 'Plugin execution failed');
      }

      return response.data as T;
    } catch (error) {
      console.error(`[IPCRouter] Failed to invoke plugin ${pluginId}:`, error);
      throw error;
    }
  }

  /**
   * Invoke multiple plugin commands in parallel
   */
  async invokePluginBatch<T = any>(
    requests: Array<{ pluginId: string; command: string; args?: any }>
  ): Promise<Array<{ success: boolean; data?: T; error?: string }>> {
    const promises = requests.map(req =>
      this.invokePlugin<T>(req.pluginId, req.command, req.args)
        .then(data => ({ success: true, data }))
        .catch(error => ({
          success: false,
          error: error.message || 'Unknown error',
        }))
    );

    return Promise.all(promises);
  }

  /**
   * Subscribe to backend events
   */
  async on(event: string, callback: (data: any) => void): Promise<void> {
    try {
      // Unsubscribe if already listening
      if (this.eventListeners.has(event)) {
        await this.off(event);
      }

      // Subscribe to event
      const unlisten = await listen(event, (evt) => {
        callback(evt.payload);
      });

      this.eventListeners.set(event, unlisten);
      console.log(`[IPCRouter] Subscribed to event: ${event}`);
    } catch (error) {
      console.error(`[IPCRouter] Failed to subscribe to event ${event}:`, error);
    }
  }

  /**
   * Unsubscribe from backend events
   */
  async off(event: string): Promise<void> {
    const unlisten = this.eventListeners.get(event);
    if (unlisten) {
      unlisten();
      this.eventListeners.delete(event);
      console.log(`[IPCRouter] Unsubscribed from event: ${event}`);
    }
  }

  /**
   * Unsubscribe from all events
   */
  async offAll(): Promise<void> {
    for (const [event, unlisten] of this.eventListeners.entries()) {
      unlisten();
      console.log(`[IPCRouter] Unsubscribed from event: ${event}`);
    }
    this.eventListeners.clear();
  }

  /**
   * Invoke a generic Tauri command
   */
  async invoke<T = any>(command: string, args?: any): Promise<T> {
    try {
      return await invoke<T>(command, args);
    } catch (error) {
      console.error(`[IPCRouter] Failed to invoke command ${command}:`, error);
      throw error;
    }
  }
}

// Global singleton instance
export const ipcRouter = new IPCRouter();
