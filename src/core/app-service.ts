/**
 * Application Service
 *
 * Service layer for application discovery, search, and launching.
 * Handles IPC communication with the backend and provides caching.
 */

import { invoke } from '@tauri-apps/api/core';
import type { Application, AppDiscoveryResponse, AppLaunchRequest } from '../types/app';

// Cache duration: 24 hours
const CACHE_DURATION = 24 * 60 * 60 * 1000;

class AppService {
  private appsCache: Application[] | null = null;
  private iconsCache: Map<string, string> = new Map();
  private cacheTimestamp: number = 0;

  /**
   * Discover system applications
   * Uses 24-hour cache to avoid unnecessary IPC calls
   */
  async discoverApps(forceRefresh = false): Promise<Application[]> {
    const now = Date.now();

    // Check cache unless force refresh is requested
    if (!forceRefresh && this.appsCache && (now - this.cacheTimestamp) < CACHE_DURATION) {
      console.log('[AppService] Using cached apps');
      return this.appsCache;
    }

    console.log('[AppService] Discovering apps from backend...');

    try {
      const response = await invoke<AppDiscoveryResponse>('app_discover');

      if (response.from_cache) {
        console.log('[AppService] Backend returned cached results');
      } else {
        console.log('[AppService] Backend performed fresh discovery');
      }

      this.appsCache = response.apps;
      this.cacheTimestamp = now;

      console.log(`[AppService] Discovered ${response.total} applications`);
      return response.apps;
    } catch (error) {
      console.error('[AppService] Failed to discover apps:', error);

      // Return cached apps if available, even if expired
      if (this.appsCache) {
        console.warn('[AppService] Returning expired cache due to error');
        return this.appsCache;
      }

      throw error;
    }
  }

  /**
   * Search applications by query
   */
  async searchApps(query: string): Promise<Application[]> {
    if (!query.trim()) {
      return this.discoverApps();
    }

    const apps = await this.discoverApps();
    const lowerQuery = query.toLowerCase();

    return apps.filter(app => {
      // Match name
      if (app.name.toLowerCase().includes(lowerQuery)) {
        return true;
      }

      // Match display name
      if (app.display_name.toLowerCase().includes(lowerQuery)) {
        return true;
      }

      // Match description
      if (app.description?.toLowerCase().includes(lowerQuery)) {
        return true;
      }

      // Match keywords
      if (app.keywords.some(k => k.toLowerCase().includes(lowerQuery))) {
        return true;
      }

      return false;
    });
  }

  /**
   * Launch an application
   */
  async launchApp(appId: string, args?: string[]): Promise<boolean> {
    console.log(`[AppService] Launching app: ${appId}`);

    try {
      const request: AppLaunchRequest = {
        app_id: appId,
        args,
      };

      await invoke('app_launch', { request });
      console.log(`[AppService] Successfully launched app: ${appId}`);
      return true;
    } catch (error) {
      console.error(`[AppService] Failed to launch app ${appId}:`, error);
      return false;
    }
  }

  /**
   * Get icon URL for an application
   * Backend returns base64 data URL directly
   */
  async getAppIcon(appId: string): Promise<string | null> {
    // Check cache first
    if (this.iconsCache.has(appId)) {
      return this.iconsCache.get(appId)!;
    }

    try {
      // Backend now returns base64 data URL directly
      const iconUrl = await invoke<string>('app_get_icon', { appId });

      if (!iconUrl) {
        console.warn(`[AppService] No icon available for app: ${appId}`);
        return null;
      }

      this.iconsCache.set(appId, iconUrl);

      return iconUrl;
    } catch (error) {
      console.warn(`[AppService] Failed to get icon for ${appId}:`, error);
      return null;
    }
  }

  /**
   * Refresh the application cache
   */
  async refreshCache(): Promise<Application[]> {
    console.log('[AppService] Refreshing cache...');

    try {
      const response = await invoke<AppDiscoveryResponse>('app_refresh_cache');

      this.appsCache = response.apps;
      this.cacheTimestamp = Date.now();

      // Clear icon cache as icons may have changed
      this.iconsCache.clear();

      console.log(`[AppService] Cache refreshed: ${response.total} applications`);
      return response.apps;
    } catch (error) {
      console.error('[AppService] Failed to refresh cache:', error);
      throw error;
    }
  }

  /**
   * Clear the application cache
   */
  clearCache(): void {
    console.log('[AppService] Clearing cache...');
    this.appsCache = null;
    this.cacheTimestamp = 0;
    this.iconsCache.clear();
  }
}

// Export singleton instance
export const appService = new AppService();
