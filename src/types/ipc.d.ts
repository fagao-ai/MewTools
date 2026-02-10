/**
 * IPC Message Type Definitions
 */

/**
 * Plugin discovery response
 */
export interface PluginDiscoveryResult {
  plugins: PluginManifest[];
  errors?: Array<{
    path: string;
    error: string;
  }>;
}

/**
 * Plugin command execution request
 */
export interface PluginCommandRequest {
  plugin_id: string;
  command: string;
  args?: any;
}

/**
 * Plugin command execution response
 */
export interface PluginCommandResponse {
  success: boolean;
  data?: any;
  error?: string;
}

/**
 * Permission check request
 */
export interface PermissionCheckRequest {
  plugin_id: string;
  permissions: {
    filesystem?: {
      read?: string[];
      write?: string[];
    };
    network?: {
      domains?: string[];
    };
    process?: boolean;
    clipboard?: boolean;
    shell?: boolean;
  };
}

/**
 * Permission check response
 */
export interface PermissionCheckResponse {
  allowed: boolean;
  denied?: string[];
  reason?: string;
}

/**
 * Plugin manifest retrieval response
 */
export interface PluginManifestResponse {
  manifest?: PluginManifest;
  error?: string;
}

/**
 * Plugin path resolution request
 */
export interface PluginPathRequest {
  plugin_id: string;
  path: string;
}

/**
 * Plugin path resolution response
 */
export interface PluginPathResponse {
  resolved_path: string;
  error?: string;
}

/**
 * Plugin load/unload response
 */
export interface PluginOperationResponse {
  success: boolean;
  error?: string;
}
