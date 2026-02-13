/**
 * MewTools Plugin SDK - Type Definitions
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
    frontend?: string;
    frontendBundle?: string;
    backend?: string;
  };

  // Activation
  activation: {
    keywords: string[];
    shortcuts?: string[];
    autoload?: boolean;
    triggers?: string[];
  };

  // Permissions
  permissions?: {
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

  // UI Configuration
  ui?: {
    width?: number;
    height?: number;
    resizable?: boolean;
    theme?: 'light' | 'dark' | 'auto';
  };

  // Settings schema
  settings?: {
    schema?: Record<string, any>;
    defaults?: Record<string, any>;
  };
}

/**
 * Plugin API - Main interface for plugin instances
 */
export interface PluginAPI {
  readonly manifest: PluginManifest;

  // Lifecycle hooks
  onLoad?(): void | Promise<void>;
  onUnload?(): void | Promise<void>;
  onActivate?(query: string): void | Promise<void>;
  onDeactivate?(): void | Promise<void>;

  // Command execution
  execute?(command: string, args?: any): Promise<any>;

  // Vue component
  component?: any;
}

/**
 * Plugin context provided to each plugin instance
 */
export interface PluginContext {
  query: string;
  state: StateManager;

  /**
   * @deprecated Use storage instead
   */
  settings: SettingsManager;

  storage: PluginStorage;
  ui: UIController;
  clipboard: ClipboardManager;
  plugins: PluginRegistry;
  utils: PluginUtils;
  keyboard: KeyboardManager;
}

/**
 * State management (runtime, in-memory)
 */
export interface StateManager {
  get<T = any>(key: string): T | undefined;
  set<T = any>(key: string, value: T): void;
  delete(key: string): void;
  clear(): void;
  has(key: string): boolean;
}

/**
 * Settings management (deprecated, use storage instead)
 */
export interface SettingsManager {
  get<T = any>(key: string): Promise<T | undefined>;
  set<T = any>(key: string, value: T): Promise<void>;
  getAll(): Promise<Record<string, any>>;
  reset(): Promise<void>;
}

/**
 * Plugin Storage API (Tauri Store based)
 */
export interface PluginStorage {
  get<T = any>(key: string): Promise<T | null>;
  set<T = any>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
  has(key: string): Promise<boolean>;
  getAll(): Promise<Record<string, any>>;
  clear(): Promise<void>;
  keys(): Promise<string[]>;
  size(): Promise<number>;
  export(): Promise<string>;
  import(jsonString: string): Promise<void>;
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
  setAutoHide(allow: boolean): void;
  getAutoHide(): boolean;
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
 * Utility functions
 */
export interface PluginUtils {
  debounce<T extends (...args: any[]) => any>(
    fn: T,
    delay: number
  ): (...args: Parameters<T>) => void;

  throttle<T extends (...args: any[]) => any>(
    fn: T,
    delay: number
  ): (...args: Parameters<T>) => void;

  path: {
    join(...parts: string[]): string;
    basename(path: string): string;
    dirname(path: string): string;
    extname(path: string): string;
    resolve(...parts: string[]): string;
  };

  hash(input: string, algorithm?: 'md5' | 'sha1' | 'sha256'): Promise<string>;
  uuid(): string;
}

/**
 * Keyboard action types returned by keyboard handlers
 */
export type KeyboardAction = 'consume' | 'closePlugin' | 'continue';

/**
 * Keyboard handler with priority
 */
export interface KeyboardHandler {
  /**
   * Higher priority handlers are called first
   */
  priority: number;
  /**
   * Handler function that processes keyboard events
   */
  handle: (event: KeyboardEvent) => KeyboardAction;
}

/**
 * Keyboard manager for handling keyboard events in plugins
 */
export interface KeyboardManager {
  /**
   * Process a keyboard event through all registered handlers
   * @param event - The keyboard event to process
   * @returns true if event was consumed and should not propagate further
   */
  processEvent(event: KeyboardEvent): boolean;

  /**
   * Register a keyboard event handler with simplified API
   * @param handler - Function that processes keyboard events
   * @param priority - Higher values are called first (default: 0)
   * @returns Unregister function
   *
   * @example
   * ```typescript
   * const unregister = context.keyboard.onKeyboard((event) => {
   *   if (event.key === 'Escape' && isModalOpen) {
   *     closeModal();
   *     return 'consume'; // Event handled, don't close plugin
   *   }
   *   return 'closePlugin'; // Allow plugin to close
   * }, 100);
   *
   * // Later, unregister the handler
   * unregister();
   * ```
   */
  onKeyboard(
    handler: (event: KeyboardEvent) => KeyboardAction,
    priority?: number
  ): () => void;

  /**
   * Register a keyboard handler with full options
   */
  register(handler: KeyboardHandler): void;

  /**
   * Unregister a keyboard handler
   */
  unregister(handler: KeyboardHandler): void;

  /**
   * Clear all registered handlers
   */
  clear(): void;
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
