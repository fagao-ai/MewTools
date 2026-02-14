/**
 * Application Launcher Type Definitions
 */

/**
 * Represents a discovered system application
 */
export interface Application {
  /** Unique identifier (e.g., "com.google.Chrome") */
  id: string;

  /** Application name (e.g., "Google Chrome") */
  name: string;

  /** Localized display name */
  display_name: string;

  /** Application description */
  description?: string;

  /** Path to executable file */
  executable_path: string;

  /** Path to application icon (if available) */
  icon_path?: string;

  /** Search keywords for fuzzy matching */
  keywords: string[];

  /** Platform identifier */
  platform: string;
}

/**
 * Application discovery response
 */
export interface AppDiscoveryResponse {
  /** Discovered applications */
  apps: Application[];

  /** Whether results came from cache */
  from_cache: boolean;

  /** Total number of applications discovered */
  total: number;
}

/**
 * Application launch request
 */
export interface AppLaunchRequest {
  /** Application ID to launch */
  app_id: string;

  /** Optional arguments to pass to application */
  args?: string[];
}
