/**
 * MewTools Plugin Type Definitions
 */

/**
 * Plugin manifest schema
 */
export interface PluginManifest {
  // Metadata
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  icon?: string;

  // Plugin type
  type: 'frontend' | 'backend' | 'hybrid';

  // Entry points
  entry?: {
    frontend?: string;        // Path to frontend entry file (relative to plugin directory) - used in dev mode
    frontendBundle?: string;  // Path to compiled frontend bundle - used in production mode
    backend?: string;         // Backend library name for native plugins
  };

  // Activation
  activation: {
    keywords: string[];       // Search keywords to trigger plugin
    shortcuts?: string[];     // Global keyboard shortcuts (e.g., "Cmd+Shift+C")
    autoload?: boolean;       // Load on startup
    triggers?: string[];      // Custom trigger patterns (e.g., "calc:", "search:")
  };

  // Permissions
  permissions?: {
    filesystem?: {
      read?: string[];   // Glob patterns for readable paths
      write?: string[];  // Glob patterns for writable paths
    };
    network?: {
      domains?: string[];  // Allowed domains for network access
    };
    process?: boolean;     // Execute system processes
    clipboard?: boolean;   // Access clipboard
    shell?: boolean;       // Execute shell commands
  };

  // UI Configuration
  ui?: {
    width?: number;
    height?: number;
    resizable?: boolean;
    theme?: 'light' | 'dark' | 'auto';
  };

  // Settings schema (JSON Schema)
  settings?: {
    schema?: Record<string, any>;
    defaults?: Record<string, any>;
  };
}

/**
 * Plugin API - Main interface for plugin instances
 */
export interface PluginAPI {
  // Metadata
  readonly manifest: PluginManifest;

  // Lifecycle hooks
  onLoad?(): void | Promise<void>;
  onUnload?(): void | Promise<void>;
  onActivate?(query: string): void | Promise<void>;
  onDeactivate?(): void | Promise<void>;

  // Command execution (for backend/hybrid plugins)
  execute?(command: string, args?: any): Promise<any>;

  // Vue component (for frontend/hybrid plugins)
  component?: any;
}

/**
 * Plugin context provided to each plugin instance
 */
export interface PluginContext {
  // Query and state
  query: string;  // Current search query
  state: StateManager;
  settings: SettingsManager;

  // UI control
  ui: UIController;

  // System access
  clipboard: ClipboardManager;

  // Inter-plugin communication
  plugins: PluginRegistry;

  // Utilities
  utils: PluginUtils;
}

/**
 * State management for plugins
 */
export interface StateManager {
  get<T = any>(key: string): T | undefined;
  set<T = any>(key: string, value: T): void;
  delete(key: string): void;
  clear(): void;
  has(key: string): boolean;
}

/**
 * Settings management
 */
export interface SettingsManager {
  get<T = any>(key: string): Promise<T | undefined>;
  set<T = any>(key: string, value: T): Promise<void>;
  getAll(): Promise<Record<string, any>>;
  reset(): Promise<void>;
}

/**
 * UI control methods
 */
export interface UIController {
  show(): void;
  hide(): void;
  resize(width: number, height: number): void;
  notify(message: string, type?: 'info' | 'success' | 'warning' | 'error'): void;
  setHeight(height: number): void;
}

/**
 * Clipboard operations
 */
export interface ClipboardManager {
  readText(): Promise<string>;
  writeText(text: string): Promise<void>;
  readImage?(): Promise<Blob | null>;
  writeImage?(image: Blob): Promise<void>;
}

/**
 * Plugin registry for inter-plugin communication
 */
export interface PluginRegistry {
  get(id: string): PluginAPI | undefined;
  getAll(): PluginAPI[];
  invoke(pluginId: string, command: string, args?: any): Promise<any>;
}

/**
 * Utility functions provided to plugins
 */
export interface PluginUtils {
  // Timing utilities
  debounce<T extends (...args: any[]) => any>(
    fn: T,
    delay: number
  ): (...args: Parameters<T>) => void;

  throttle<T extends (...args: any[]) => any>(
    fn: T,
    delay: number
  ): (...args: Parameters<T>) => void;

  // Path utilities
  path: {
    join(...parts: string[]): string;
    basename(path: string): string;
    dirname(path: string): string;
    extname(path: string): string;
    resolve(...parts: string[]): string;
  };

  // Hashing
  hash(input: string, algorithm?: 'md5' | 'sha1' | 'sha256'): Promise<string>;

  // UUID generation
  uuid(): string;
}

/**
 * Plugin instance with metadata
 */
export interface LoadedPlugin {
  manifest: PluginManifest;
  api: PluginAPI;
  enabled: boolean;
  loaded: boolean;
}
