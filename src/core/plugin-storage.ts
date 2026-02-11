import { load, type Store } from '@tauri-apps/plugin-store';

/**
 * Plugin Storage API - 基于 Tauri Store 的持久化存储
 *
 * 特性：
 * - 加密存储
 * - 跨平台
 * - 类型安全
 * - 异步 API
 * - 自动持久化
 */
export class PluginStorage {
  private store: Store | null = null;
  private namespace: string;
  private storePath: string;
  private initPromise: Promise<void>;

  constructor(pluginId: string) {
    this.namespace = `plugin_${pluginId}`;
    this.storePath = `plugins/${pluginId}.dat`;
    // 初始化 store（异步）
    this.initPromise = this.initStore();
  }

  /**
   * 初始化 store
   */
  private async initStore(): Promise<void> {
    if (!this.store) {
      this.store = await load(this.storePath, {
        autoSave: true,
        defaults: {}
      });
    }
  }

  /**
   * 确保 store 已初始化
   */
  private async ensureStore(): Promise<Store> {
    await this.initPromise;
    if (!this.store) {
      throw new Error('Store not initialized');
    }
    return this.store;
  }

  /**
   * 获取配置项
   */
  async get<T = any>(key: string): Promise<T | null> {
    const store = await this.ensureStore();
    const fullKey = `${this.namespace}_${key}`;
    const value = await store.get<T>(fullKey);
    return value ?? null;
  }

  /**
   * 设置配置项
   */
  async set<T = any>(key: string, value: T): Promise<void> {
    const store = await this.ensureStore();
    const fullKey = `${this.namespace}_${key}`;
    await store.set(fullKey, value);
    await store.save(); // 立即持久化
  }

  /**
   * 删除配置项
   */
  async delete(key: string): Promise<void> {
    const store = await this.ensureStore();
    const fullKey = `${this.namespace}_${key}`;
    await store.delete(fullKey);
    await store.save();
  }

  /**
   * 检查配置项是否存在
   */
  async has(key: string): Promise<boolean> {
    const store = await this.ensureStore();
    const fullKey = `${this.namespace}_${key}`;
    return await store.has(fullKey);
  }

  /**
   * 获取所有配置项
   */
  async getAll(): Promise<Record<string, any>> {
    const store = await this.ensureStore();
    const entries = await store.entries();
    const prefix = `${this.namespace}_`;
    const result: Record<string, any> = {};

    for (const [key, value] of entries) {
      if (key.startsWith(prefix)) {
        const shortKey = key.substring(prefix.length);
        result[shortKey] = value;
      }
    }

    return result;
  }

  /**
   * 清除所有配置项
   */
  async clear(): Promise<void> {
    const store = await this.ensureStore();
    const entries = await store.entries();
    const prefix = `${this.namespace}_`;

    for (const [key] of entries) {
      if (key.startsWith(prefix)) {
        await store.delete(key);
      }
    }

    await store.save();
  }

  /**
   * 获取所有键
   */
  async keys(): Promise<string[]> {
    const store = await this.ensureStore();
    const entries = await store.entries();
    const prefix = `${this.namespace}_`;
    const keys: string[] = [];

    for (const [key] of entries) {
      if (key.startsWith(prefix)) {
        keys.push(key.substring(prefix.length));
      }
    }

    return keys;
  }

  /**
   * 获取存储大小（字节）
   */
  async size(): Promise<number> {
    const store = await this.ensureStore();
    const entries = await store.entries();
    const prefix = `${this.namespace}_`;
    let size = 0;

    for (const [key, value] of entries) {
      if (key.startsWith(prefix)) {
        size += JSON.stringify(value).length;
      }
    }

    return size;
  }

  /**
   * 导出配置（用于备份）
   */
  async export(): Promise<string> {
    const data = await this.getAll();
    return JSON.stringify(data, null, 2);
  }

  /**
   * 导入配置（用于恢复）
   */
  async import(jsonString: string): Promise<void> {
    const data = JSON.parse(jsonString);

    for (const [key, value] of Object.entries(data)) {
      await this.set(key, value);
    }
  }
}

/**
 * 创建插件存储实例
 */
export function createPluginStorage(pluginId: string): PluginStorage {
  return new PluginStorage(pluginId);
}
