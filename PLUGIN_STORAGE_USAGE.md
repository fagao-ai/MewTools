# Plugin Storage API - 使用指南

## ✅ 已完成的实施

### 1. 依赖已安装
- ✅ 前端: `@tauri-apps/plugin-store`
- ✅ 后端: `tauri-plugin-store = "2"`
- ✅ 后端已初始化: `tauri_plugin_store::Builder::new().build()`

### 2. SDK 已创建
- ✅ `src/core/plugin-storage.ts` - Storage SDK 实现
- ✅ `src/types/plugin.d.ts` - TypeScript 类型定义
- ✅ `src/core/plugin-context.ts` - 集成到 PluginContext

### 3. OSS Downloader 已迁移
- ✅ 使用新的 `storage` API 替代 `settings`
- ✅ 插件前端已重新构建

## 🎯 插件开发者使用示例

### 基础用法

```typescript
// 在 Vue 组件中
<script setup lang="ts">
import { onMounted } from 'vue';
import type { PluginContext } from '../../../src/types/plugin';

const props = defineProps<{ context: PluginContext }>();

// 1. 保存配置
const saveConfig = async () => {
  await props.context.storage.set('api_key', 'sk-xxx');
  await props.context.storage.set('user_config', {
    theme: 'dark',
    language: 'zh-CN'
  });
  console.log('Configuration saved!');
};

// 2. 读取配置
const loadConfig = async () => {
  const apiKey = await props.context.storage.get<string>('api_key');
  const config = await props.context.storage.get<UserConfig>('user_config');

  if (apiKey) {
    console.log('API Key:', apiKey);
  }
  if (config) {
    console.log('Config:', config);
  }
};

// 3. 自动加载配置
onMounted(async () => {
  await loadConfig();
});
</script>
```

### 完整示例 (OSS Downloader)

```typescript
interface OssConfig {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  accessKeySecret: string;
}

const config = ref<OssConfig>({
  endpoint: '',
  bucket: '',
  accessKeyId: '',
  accessKeySecret: '',
});

// 保存配置
const saveConfig = async () => {
  try {
    await props.context.storage.set('oss_config', config.value);
    console.log('✅ Configuration saved to Tauri Store');
  } catch (error) {
    console.error('❌ Save failed:', error);
  }
};

// 加载配置
const loadConfig = async () => {
  try {
    const savedConfig = await props.context.storage.get<OssConfig>('oss_config');
    if (savedConfig) {
      config.value = savedConfig;
      console.log('✅ Configuration loaded from Tauri Store');
    }
  } catch (error) {
    console.error('❌ Load failed:', error);
  }
};

// 组件挂载时自动加载
onMounted(async () => {
  await loadConfig();
});
```

### 高级功能

```typescript
// 检查配置是否存在
const hasConfig = await props.context.storage.has('oss_config');
if (hasConfig) {
  console.log('Configuration exists');
}

// 获取所有配置
const allData = await props.context.storage.getAll();
console.log('All stored data:', allData);

// 获取所有键
const keys = await props.context.storage.keys();
console.log('Stored keys:', keys);

// 删除单个配置
await props.context.storage.delete('api_key');

// 清空所有配置
await props.context.storage.clear();

// 导出配置（备份）
const json = await props.context.storage.export();
downloadFile('config.json', json);

// 导入配置（恢复）
const json = await readFile();
await props.context.storage.import(json);

// 获取存储大小
const size = await props.context.storage.size();
console.log(`Storage size: ${size} bytes`);
```

## 📊 对比：settings vs storage

### 旧方式 (settings - localStorage)
```typescript
// ❌ 使用 localStorage（已废弃）
await props.context.settings.set('config', data);
const data = await props.context.settings.get('config');
```

**问题：**
- 明文存储，不安全
- 容量限制 ~5MB
- 数据存储在浏览器中
- 同步操作，可能阻塞 UI

### 新方式 (storage - Tauri Store)
```typescript
// ✅ 使用 Tauri Store（推荐）
await props.context.storage.set('config', data);
const data = await props.context.storage.get('config');
```

**优势：**
- ✅ 支持加密
- ✅ 无容量限制
- ✅ 存储在文件系统
- ✅ 异步操作，不阻塞 UI
- ✅ 跨平台支持

## 🗂️ 数据存储位置

配置文件会自动保存在：

**macOS:**
```
~/Library/Application Support/com.mewtools.app/plugins/{plugin-id}.dat
```

**Windows:**
```
C:\Users\{username}\AppData\Roaming\com.mewtools.app\plugins\{plugin-id}.dat
```

**Linux:**
```
~/.local/share/com.mewtools.app/plugins/{plugin-id}.dat
```

## 🔒 安全性

### 默认配置
- 数据以 JSON 格式存储
- 每个插件有独立的文件
- 自动命名空间隔离

### 启用加密（可选）
如果需要更高的安全性，可以在后端配置加密：

```rust
// src-tauri/src/lib.rs
use tauri_plugin_store::StoreBuilder;

tauri::Builder::default()
    .plugin(
        StoreBuilder::new()
            .encryption_key("your-secret-encryption-key")
            .build()
    )
```

## 🧪 测试

### 测试配置是否正常工作

1. 启动应用：`pnpm tauri dev`
2. 打开 OSS Downloader 插件（输入 `oss`）
3. 填写配置并点击"Save Configuration"
4. 关闭插件并重新打开
5. 配置应该自动加载 ✅

### 验证数据文件

```bash
# macOS
ls -l ~/Library/Application\ Support/com.mewtools.app/plugins/

# 应该看到：oss-downloader.dat
```

### 查看存储内容（调试）

```typescript
// 在浏览器控制台
const storage = props.context.storage;
const all = await storage.getAll();
console.log('Stored data:', all);
```

## 📝 API 参考

### PluginStorage 接口

```typescript
interface PluginStorage {
  // 基础操作
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
  has(key: string): Promise<boolean>;

  // 批量操作
  getAll(): Promise<Record<string, any>>;
  clear(): Promise<void>;
  keys(): Promise<string[]>;

  // 高级功能
  export(): Promise<string>;
  import(jsonString: string): Promise<void>;
  size(): Promise<number>;
}
```

### 类型安全

```typescript
// 定义配置类型
interface MyPluginConfig {
  apiKey: string;
  endpoint: string;
  timeout: number;
}

// 使用泛型确保类型安全
const config = await props.context.storage.get<MyPluginConfig>('config');
if (config) {
  console.log(config.apiKey);  // ✅ TypeScript 知道类型
}

await props.context.storage.set<MyPluginConfig>('config', {
  apiKey: 'xxx',
  endpoint: 'https://api.example.com',
  timeout: 5000,
});
```

## 🎓 最佳实践

### 1. 组件挂载时加载配置
```typescript
onMounted(async () => {
  const config = await props.context.storage.get('config');
  if (config) {
    // 使用配置
  }
});
```

### 2. 保存前验证数据
```typescript
const saveConfig = async () => {
  if (!validateConfig(config.value)) {
    showError('Invalid configuration');
    return;
  }
  await props.context.storage.set('config', config.value);
};
```

### 3. 错误处理
```typescript
try {
  await props.context.storage.set('config', config);
} catch (error) {
  console.error('Save failed:', error);
  showError(`Failed to save: ${error.message}`);
}
```

### 4. 提供导出/导入功能
```typescript
// 让用户备份配置
const exportConfig = async () => {
  const json = await props.context.storage.export();
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'plugin-config.json';
  a.click();
};

// 让用户恢复配置
const importConfig = async (file: File) => {
  const json = await file.text();
  await props.context.storage.import(json);
  await loadConfig();
};
```

### 5. 定期清理（可选）
```typescript
// 如果存储了临时数据
const cleanupOldData = async () => {
  const keys = await props.context.storage.keys();
  for (const key of keys) {
    if (key.startsWith('temp_')) {
      await props.context.storage.delete(key);
    }
  }
};
```

## 🚀 迁移现有插件

### 从 settings 迁移到 storage

```typescript
// 1. 读取旧数据（localStorage）
const oldConfig = await props.context.settings.get('config');

// 2. 写入新存储（Tauri Store）
if (oldConfig) {
  await props.context.storage.set('config', oldConfig);
}

// 3. 删除旧数据（可选）
await props.context.settings.reset();

// 4. 以后只使用 storage
const config = await props.context.storage.get('config');
```

## ✅ 总结

新的 Storage API 提供了：
- ✅ **更安全**：文件系统存储，支持加密
- ✅ **更可靠**：自动持久化，跨平台支持
- ✅ **更强大**：无容量限制，丰富的 API
- ✅ **更专业**：真正的桌面应用体验

开始使用 `props.context.storage` 构建更好的插件吧！🎉
