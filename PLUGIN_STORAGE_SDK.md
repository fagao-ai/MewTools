# MewTools Plugin SDK: Storage API 升级方案

## 当前问题

**现状：使用 localStorage**
```typescript
// src/core/plugin-context.ts
function createSettingsManager(pluginId: string): SettingsManager {
  return {
    async get<T>(key: string): Promise<T | undefined> {
      const storageKey = `plugin_${pluginId}_setting_${key}`;
      const value = localStorage.getItem(storageKey);  // ❌ localStorage
      return value ? JSON.parse(value) : undefined;
    },
    // ...
  };
}
```

**localStorage 的问题：**
- ❌ 只能在浏览器环境使用
- ❌ 数据不加密，不安全
- ❌ 容量限制（通常 5-10MB）
- ❌ 同步 API，可能阻塞 UI
- ❌ 无法跨窗口共享数据
- ❌ 数据存储在浏览器中，不是真正的持久化

## 解决方案：Tauri Plugin Store

### 1. 安装依赖

**前端：**
```bash
pnpm add @tauri-apps/plugin-store
```

**后端 (src-tauri/Cargo.toml)：**
```toml
[dependencies]
tauri-plugin-store = "2"
```

### 2. 初始化 Store

**后端 (src-tauri/src/lib.rs)：**
```rust
use tauri_plugin_store::StoreExt;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::new().build())  // ✅ 添加 store 插件
        .plugin(tauri_plugin_opener::init())
        // ...
        .setup(|app| {
            // 初始化插件专用的 store
            let app_data_dir = app.path().app_data_dir()?;
            let store_path = app_data_dir.join("plugins.dat");

            // Store 会自动创建和管理
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

### 3. 创建 Plugin Storage SDK

**新文件：src/core/plugin-storage.ts**
```typescript
import { Store } from '@tauri-apps/plugin-store';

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
  private store: Store;
  private namespace: string;

  constructor(pluginId: string) {
    this.namespace = `plugin_${pluginId}`;
    // 使用单独的 store 文件，避免冲突
    this.store = new Store(`plugins/${pluginId}.dat`);
  }

  /**
   * 获取配置项
   */
  async get<T = any>(key: string): Promise<T | null> {
    const fullKey = `${this.namespace}_${key}`;
    const value = await this.store.get<T>(fullKey);
    return value ?? null;
  }

  /**
   * 设置配置项
   */
  async set<T = any>(key: string, value: T): Promise<void> {
    const fullKey = `${this.namespace}_${key}`;
    await this.store.set(fullKey, value);
    await this.store.save(); // 立即持久化
  }

  /**
   * 删除配置项
   */
  async delete(key: string): Promise<void> {
    const fullKey = `${this.namespace}_${key}`;
    await this.store.delete(fullKey);
    await this.store.save();
  }

  /**
   * 检查配置项是否存在
   */
  async has(key: string): Promise<boolean> {
    const fullKey = `${this.namespace}_${key}`;
    return await this.store.has(fullKey);
  }

  /**
   * 获取所有配置项
   */
  async getAll(): Promise<Record<string, any>> {
    const entries = await this.store.entries();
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
    const entries = await this.store.entries();
    const prefix = `${this.namespace}_`;

    for (const [key] of entries) {
      if (key.startsWith(prefix)) {
        await this.store.delete(key);
      }
    }

    await this.store.save();
  }

  /**
   * 获取所有键
   */
  async keys(): Promise<string[]> {
    const entries = await this.store.entries();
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
    const entries = await this.store.entries();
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
```

### 4. 更新 PluginContext

**修改：src/core/plugin-context.ts**
```typescript
import { PluginStorage, createPluginStorage } from './plugin-storage';

export interface PluginContext {
  query: string;
  state: StateManager;
  settings: SettingsManager;  // 保留兼容性
  storage: PluginStorage;      // ✅ 新增：Tauri Store
  ui: UIController;
  clipboard: ClipboardManager;
  plugins: PluginRegistry;
  utils: PluginUtils;
}

export function createPluginContext(pluginId: string, query?: string): PluginContext {
  return {
    query: query || '',
    state: createStateManager(pluginId),
    settings: createSettingsManager(pluginId),  // 向后兼容
    storage: createPluginStorage(pluginId),     // ✅ 新的存储 API
    ui: createUIController(),
    clipboard: createClipboardManager(),
    plugins: createPluginRegistryProxy(),
    utils: pluginUtils,
  };
}

// 可以考虑废弃 settings，统一使用 storage
```

### 5. 使用示例

**在插件中使用新的 Storage API：**

```typescript
// OssDownloader.vue
<script setup lang="ts">
const props = defineProps<{ context: PluginContext }>();

// ✅ 使用新的 storage API（推荐）
const saveConfig = async () => {
  await props.context.storage.set('oss_config', config.value);
  // 数据自动加密并持久化到文件系统
};

const loadConfig = async () => {
  const savedConfig = await props.context.storage.get<OssConfig>('oss_config');
  if (savedConfig) {
    config.value = savedConfig;
  }
};

// 其他实用方法
const exportConfig = async () => {
  const json = await props.context.storage.export();
  // 下载 JSON 文件
};

const clearAll = async () => {
  await props.context.storage.clear();
};

onMounted(async () => {
  await loadConfig();
});
</script>
```

### 6. 类型定义更新

**src/types/plugin.d.ts**
```typescript
import type { PluginStorage } from '../core/plugin-storage';

export interface PluginContext {
  query: string;
  state: StateManager;

  /**
   * @deprecated 使用 storage 代替
   * 保留用于向后兼容
   */
  settings: SettingsManager;

  /**
   * 持久化存储 API（基于 Tauri Store）
   * - 加密存储
   * - 跨平台
   * - 类型安全
   */
  storage: PluginStorage;

  ui: UIController;
  clipboard: ClipboardManager;
  plugins: PluginRegistry;
  utils: PluginUtils;
}
```

## 对比

| 特性 | localStorage | Tauri Store |
|------|-------------|-------------|
| **安全性** | 明文存储 | ✅ 可加密 |
| **容量** | ~5MB | ✅ 无限制 |
| **位置** | 浏览器 | ✅ 文件系统 |
| **性能** | 同步，阻塞 | ✅ 异步，非阻塞 |
| **跨窗口** | ❌ 不支持 | ✅ 自动同步 |
| **类型安全** | ❌ 只有字符串 | ✅ 支持任意类型 |
| **平台** | 仅 Web | ✅ 跨平台 |

## 迁移计划

### 阶段 1：添加新 API（向后兼容）
```typescript
export interface PluginContext {
  settings: SettingsManager;  // 保留
  storage: PluginStorage;     // 新增
}
```

### 阶段 2：文档和示例
- 更新文档，推荐使用 `storage`
- 所有新插件使用 `storage`
- 旧插件继续使用 `settings`

### 阶段 3：数据迁移工具
```typescript
// 提供迁移工具
async function migrateFromLocalStorage(pluginId: string) {
  const storage = createPluginStorage(pluginId);
  const prefix = `plugin_${pluginId}_setting_`;

  // 从 localStorage 迁移到 Tauri Store
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix)) {
      const shortKey = key.substring(prefix.length);
      const value = localStorage.getItem(key);
      if (value) {
        await storage.set(shortKey, JSON.parse(value));
      }
    }
  }
}
```

### 阶段 4：逐步废弃 settings
- 标记 `settings` 为 `@deprecated`
- 在新版本中移除

## SDK 文档

### 快速开始

```typescript
// 1. 获取存储实例（自动创建）
const storage = props.context.storage;

// 2. 保存数据
await storage.set('api_key', 'sk-xxx');
await storage.set('user_config', {
  theme: 'dark',
  language: 'zh-CN'
});

// 3. 读取数据
const apiKey = await storage.get<string>('api_key');
const config = await storage.get<UserConfig>('user_config');

// 4. 检查存在
if (await storage.has('api_key')) {
  console.log('API key is configured');
}

// 5. 删除数据
await storage.delete('api_key');

// 6. 清空所有
await storage.clear();
```

### 高级用法

```typescript
// 导出配置（备份）
const json = await storage.export();
downloadFile('config.json', json);

// 导入配置（恢复）
const json = await uploadFile();
await storage.import(json);

// 获取所有键
const keys = await storage.keys();
console.log('Stored keys:', keys);

// 获取所有数据
const all = await storage.getAll();
console.log('All data:', all);

// 检查存储大小
const size = await storage.size();
console.log(`Storage size: ${size} bytes`);
```

## 安全性

### 加密配置

```rust
// src-tauri/src/lib.rs
use tauri_plugin_store::StoreBuilder;

tauri::Builder::default()
    .plugin(
        StoreBuilder::new()
            .encryption_key("your-secret-key")  // ✅ 启用加密
            .build()
    )
```

### 权限控制

```json
// plugin.json
{
  "permissions": {
    "storage": {
      "scope": "plugin-only"  // 只能访问自己的数据
    }
  }
}
```

## 总结

使用 `tauri-plugin-store` 作为 SDK 的存储层：

✅ **更安全**：支持加密，数据存储在文件系统
✅ **更可靠**：自动持久化，跨窗口同步
✅ **更强大**：无容量限制，类型安全
✅ **更专业**：真正的桌面应用体验
✅ **更统一**：所有插件使用相同的存储机制

这才是桌面应用该有的样子！🎉
