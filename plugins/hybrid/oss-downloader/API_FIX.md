# 修复说明：正确使用 MewTools Plugin API

## 问题

原始代码直接访问 `window.__TAURI__`，导致错误：
```
TypeError: undefined is not an object (evaluating 'window.__TAURI__.core')
```

## 原因

在 MewTools 插件中，**不应该直接访问 Tauri API**。插件应该通过 **PluginContext** 提供的标准接口与系统交互。

## 正确的 API 使用方式

### ❌ 错误（直接使用 window.__TAURI__）

```typescript
// ❌ 不要这样做
const response = await (window as any).__TAURI__.core.invoke('plugin_execute', {
  pluginId: 'oss-downloader',
  command: 'save_config',
  args: config.value,
});

const selected = await (window as any).__TAURI__.dialog.open({
  directory: true,
});
```

### ✅ 正确（使用 PluginContext）

```typescript
// ✅ 调用后端插件
const response = await props.context.plugins.invoke(
  'oss-downloader',    // pluginId
  'save_config',       // command
  config.value         // args
);

// ✅ 使用文件对话框
import { open } from '@tauri-apps/plugin-dialog';

const selected = await open({
  directory: true,
  multiple: false,
  title: 'Select destination folder',
});
```

## PluginContext API 说明

插件通过 `props.context` 访问所有系统功能：

### 1. 后端插件调用
```typescript
interface PluginRegistry {
  invoke(pluginId: string, command: string, args?: any): Promise<any>;
}

// 使用方式
const result = await props.context.plugins.invoke('plugin-id', 'command', args);
```

### 2. UI 控制
```typescript
interface UIController {
  show(): void;
  hide(): void;
  resize(width: number, height: number): void;
  notify(message: string, type?: 'info' | 'success' | 'warning' | 'error'): void;
}

// 使用方式
props.context.ui.notify('Operation completed', 'success');
```

### 3. 剪贴板
```typescript
interface ClipboardManager {
  readText(): Promise<string>;
  writeText(text: string): Promise<void>;
}

// 使用方式
await props.context.clipboard.writeText('text to copy');
```

### 4. 状态管理
```typescript
interface StateManager {
  get<T>(key: string): T | undefined;
  set<T>(key: string, value: T): void;
}

// 使用方式
props.context.state.set('myKey', 'myValue');
```

### 5. 设置管理
```typescript
interface SettingsManager {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
}

// 使用方式
await props.context.settings.set('apiKey', 'xxx');
```

## Tauri API 的正确导入

对于需要直接使用的 Tauri API（如文件对话框），从包中导入：

```typescript
// ✅ 文件对话框
import { open, save } from '@tauri-apps/plugin-dialog';

// ✅ 窗口控制
import { getCurrentWindow } from '@tauri-apps/api/window';

// ✅ 文件系统
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs';
```

这些导入在 `vite.config.plugin.ts` 中已经配置为外部依赖：

```typescript
external: [
  'vue',
  '@tauri-apps/api/core',
  '@tauri-apps/api',
  '@tauri-apps/plugin-clipboard-manager',
  '@tauri-apps/plugin-dialog',  // ← 允许导入
  '@tauri-apps/plugin-opener',
]
```

## 修复后的代码对比

### index.ts

**修复前:**
```typescript
async onLoad() {
  // ❌ 手动调用 plugin_load
  const response = await (window as any).__TAURI__.core.invoke('plugin_load', {
    pluginId: 'oss-downloader',
  });
}
```

**修复后:**
```typescript
async onLoad() {
  // ✅ 不需要手动加载，系统会自动处理
  console.log('[OssDownloader] Plugin loaded');
}
```

### OssDownloader.vue

**修复前:**
```typescript
import { ref, computed } from 'vue';

const saveConfig = async () => {
  // ❌ 直接调用 Tauri IPC
  const response = await (window as any).__TAURI__.core.invoke('plugin_execute', {
    pluginId: 'oss-downloader',
    command: 'save_config',
    args: config.value,
  });
};

const selectPath = async () => {
  // ❌ 直接访问 dialog API
  const selected = await (window as any).__TAURI__.dialog.open({...});
};
```

**修复后:**
```typescript
import { ref, computed } from 'vue';
import { open } from '@tauri-apps/plugin-dialog';  // ✅ 正确导入

const saveConfig = async () => {
  // ✅ 使用 PluginContext
  const response = await props.context.plugins.invoke(
    'oss-downloader',
    'save_config',
    config.value
  );
};

const selectPath = async () => {
  // ✅ 使用导入的 API
  const selected = await open({
    directory: true,
    multiple: false,
    title: 'Select destination folder',
  });
};
```

## 为什么这样设计？

### 1. **抽象和封装**
- 插件不需要知道底层实现细节
- 系统可以在不破坏插件的情况下改变实现

### 2. **权限控制**
- 所有系统调用都通过 PluginContext
- 可以在这一层实施权限检查和审计

### 3. **类型安全**
- TypeScript 类型定义完整
- 编译时就能发现错误

### 4. **测试友好**
- 可以 mock PluginContext 进行单元测试
- 不依赖真实的 Tauri 环境

### 5. **统一接口**
- 所有插件使用相同的 API
- 降低学习成本

## 总结

在 MewTools 插件开发中：

✅ **DO**: 使用 `props.context.*` 访问系统功能
✅ **DO**: 从 `@tauri-apps/*` 导入需要的 API
✅ **DO**: 参考现有插件的实现（如 image-converter）

❌ **DON'T**: 直接访问 `window.__TAURI__`
❌ **DON'T**: 手动调用底层 IPC 命令
❌ **DON'T**: 绕过 PluginContext 抽象层
