# MewTools Plugin SDK 重构方案

## 当前问题

### 插件开发者需要这样写：
```typescript
import type { PluginContext } from '../../../src/types/plugin';
import type { PluginAPI, PluginManifest } from '../../../src/types/plugin';
```

**问题：**
- ❌ 路径丑陋（`../../../`）
- ❌ 依赖项目结构
- ❌ 不像正式的 SDK
- ❌ 移动文件会破坏导入
- ❌ 没有版本控制

## 解决方案：创建独立的 SDK 包

### 理想的开发体验：
```typescript
// ✅ 专业的 SDK 导入
import type { PluginContext, PluginAPI } from '@mewtools/plugin-sdk';
import { definePlugin } from '@mewtools/plugin-sdk';

// ✅ 使用 SDK 工具函数
export default definePlugin((context) => {
  return {
    manifest: context,
    component: MyComponent,
    onLoad() { ... }
  };
});
```

## 方案 1：独立 NPM 包（推荐）

### 结构
```
mewtools/
├── packages/
│   ├── plugin-sdk/              # ✅ 独立的 SDK 包
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── src/
│   │   │   ├── index.ts         # 主入口
│   │   │   ├── types.ts         # 类型定义
│   │   │   ├── storage.ts       # Storage API
│   │   │   ├── helpers.ts       # 工具函数
│   │   │   └── vue.ts           # Vue 相关
│   │   └── dist/                # 构建输出
│   └── app/                     # 主应用
└── plugins/                     # 插件目录
```

### package.json
```json
{
  "name": "@mewtools/plugin-sdk",
  "version": "0.1.0",
  "description": "MewTools Plugin Development SDK",
  "main": "./dist/index.js",
  "module": "./dist/index.mjs",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "import": "./dist/index.mjs",
      "require": "./dist/index.js",
      "types": "./dist/index.d.ts"
    }
  },
  "files": ["dist"],
  "peerDependencies": {
    "vue": "^3.0.0",
    "@tauri-apps/api": "^2.0.0",
    "@tauri-apps/plugin-store": "^2.0.0"
  }
}
```

### SDK 内容
```typescript
// packages/plugin-sdk/src/index.ts
export * from './types';
export * from './storage';
export * from './helpers';
export { definePlugin } from './helpers';

// packages/plugin-sdk/src/types.ts
export interface PluginContext { ... }
export interface PluginAPI { ... }
export interface PluginManifest { ... }
export interface PluginStorage { ... }

// packages/plugin-sdk/src/helpers.ts
export function definePlugin(factory: (context: PluginContext) => PluginAPI) {
  return factory;
}

export function usePluginContext() {
  // Vue composable
}
```

### 插件使用
```typescript
// plugins/my-plugin/index.ts
import { definePlugin } from '@mewtools/plugin-sdk';
import type { PluginContext } from '@mewtools/plugin-sdk';
import MyComponent from './MyComponent.vue';

export default definePlugin((context: PluginContext) => ({
  manifest: context,
  component: MyComponent,
  async onLoad() {
    console.log('Plugin loaded');
  }
}));
```

## 方案 2：本地 Package（简单）

如果不想发布 NPM，可以使用 workspace：

### 结构
```
mewtools/
├── packages/
│   └── plugin-sdk/              # 本地包
│       ├── package.json
│       └── src/
└── plugins/
```

### Root package.json
```json
{
  "workspaces": ["packages/*", "plugins/*"],
  "dependencies": {
    "@mewtools/plugin-sdk": "workspace:*"
  }
}
```

### 插件使用
```json
// plugins/my-plugin/package.json
{
  "dependencies": {
    "@mewtools/plugin-sdk": "workspace:*"
  }
}
```

```typescript
// 直接导入，pnpm 会自动解析
import { definePlugin } from '@mewtools/plugin-sdk';
```

## 方案 3：Path Alias（最简单，不推荐）

### tsconfig.json
```json
{
  "compilerOptions": {
    "paths": {
      "@mewtools/sdk": ["./src/types/plugin.d.ts"],
      "@mewtools/sdk/*": ["./src/core/*"]
    }
  }
}
```

### 使用
```typescript
import type { PluginContext } from '@mewtools/sdk';
```

**问题：**
- ❌ 只是路径别名，不是真正的包
- ❌ 没有独立的版本
- ❌ 配置复杂

## 推荐实施方案

### 阶段 1：创建 SDK 包结构
```bash
mkdir -p packages/plugin-sdk/src
cd packages/plugin-sdk
pnpm init
```

### 阶段 2：移动类型定义
```typescript
// packages/plugin-sdk/src/types.ts
export interface PluginContext { ... }
export interface PluginAPI { ... }
export interface PluginManifest { ... }
export interface PluginStorage { ... }
// 从 src/types/plugin.d.ts 移动过来
```

### 阶段 3：创建工具函数
```typescript
// packages/plugin-sdk/src/helpers.ts
export function definePlugin(
  factory: (context: PluginContext) => PluginAPI
): (context: PluginContext) => PluginAPI {
  return factory;
}

// Vue composable
export function usePluginStorage() {
  const context = inject<PluginContext>('pluginContext');
  return context?.storage;
}
```

### 阶段 4：构建配置
```typescript
// packages/plugin-sdk/tsup.config.ts
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  external: ['vue', '@tauri-apps/api', '@tauri-apps/plugin-store']
});
```

### 阶段 5：主应用引用
```typescript
// src/types/plugin.d.ts -> 重新导出
export * from '@mewtools/plugin-sdk';
```

## SDK 完整内容

### 1. 类型定义
```typescript
// packages/plugin-sdk/src/types.ts
export interface PluginContext {
  query: string;
  state: StateManager;
  storage: PluginStorage;
  ui: UIController;
  clipboard: ClipboardManager;
  plugins: PluginRegistry;
  utils: PluginUtils;
}

export interface PluginAPI {
  manifest: PluginManifest;
  component?: any;
  onLoad?(): void | Promise<void>;
  onUnload?(): void | Promise<void>;
  onActivate?(query: string): void | Promise<void>;
  onDeactivate?(): void | Promise<void>;
  execute?(command: string, args?: any): Promise<any>;
}

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  type: 'frontend' | 'backend' | 'hybrid';
  // ...
}

export interface PluginStorage {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
  has(key: string): Promise<boolean>;
  getAll(): Promise<Record<string, any>>;
  clear(): Promise<void>;
  keys(): Promise<string[]>;
  export(): Promise<string>;
  import(json: string): Promise<void>;
  size(): Promise<number>;
}

// ...其他接口
```

### 2. 工具函数
```typescript
// packages/plugin-sdk/src/helpers.ts
import type { PluginContext, PluginAPI } from './types';

/**
 * 定义插件
 */
export function definePlugin(
  factory: (context: PluginContext) => PluginAPI
): (context: PluginContext) => PluginAPI {
  return factory;
}

/**
 * 创建简单的前端插件
 */
export function defineFrontendPlugin(options: {
  component: any;
  onLoad?: () => void | Promise<void>;
  onActivate?: (query: string) => void | Promise<void>;
}) {
  return (context: PluginContext) => ({
    manifest: context as any,
    ...options
  });
}

/**
 * 创建后端代理插件
 */
export function defineBackendPlugin(options: {
  execute: (command: string, args?: any) => Promise<any>;
}) {
  return (context: PluginContext) => ({
    manifest: context as any,
    ...options
  });
}
```

### 3. Vue Composables
```typescript
// packages/plugin-sdk/src/vue.ts
import { inject } from 'vue';
import type { PluginContext } from './types';

const PLUGIN_CONTEXT_KEY = Symbol('pluginContext');

/**
 * 获取插件上下文
 */
export function usePluginContext(): PluginContext {
  const context = inject<PluginContext>(PLUGIN_CONTEXT_KEY);
  if (!context) {
    throw new Error('Plugin context not provided');
  }
  return context;
}

/**
 * 获取插件存储
 */
export function usePluginStorage() {
  return usePluginContext().storage;
}

/**
 * 获取插件 UI 控制器
 */
export function usePluginUI() {
  return usePluginContext().ui;
}

/**
 * 获取剪贴板管理器
 */
export function useClipboard() {
  return usePluginContext().clipboard;
}
```

### 4. 主入口
```typescript
// packages/plugin-sdk/src/index.ts

// 导出所有类型
export * from './types';

// 导出工具函数
export * from './helpers';

// 导出 Vue composables
export * from './vue';

// 默认导出
export { definePlugin } from './helpers';
```

## 使用示例

### 基础插件
```typescript
// plugins/my-plugin/index.ts
import { definePlugin } from '@mewtools/plugin-sdk';
import type { PluginContext } from '@mewtools/plugin-sdk';
import MyComponent from './MyComponent.vue';

export default definePlugin((context: PluginContext) => ({
  manifest: context,
  component: MyComponent,
}));
```

### Vue 组件中使用
```vue
<!-- plugins/my-plugin/MyComponent.vue -->
<script setup lang="ts">
import { usePluginStorage, usePluginUI } from '@mewtools/plugin-sdk';

const storage = usePluginStorage();
const ui = usePluginUI();

const saveConfig = async () => {
  await storage.set('config', { theme: 'dark' });
  ui.notify('Saved!', 'success');
};
</script>
```

### 简化的插件定义
```typescript
// plugins/simple-plugin/index.ts
import { defineFrontendPlugin } from '@mewtools/plugin-sdk';
import MyComponent from './MyComponent.vue';

export default defineFrontendPlugin({
  component: MyComponent,
  onLoad() {
    console.log('Loaded!');
  }
});
```

## 对比

| 方式 | 导入路径 | 版本控制 | 类型支持 | 工具函数 |
|------|---------|---------|---------|---------|
| 当前 | `../../../src/types/plugin` | ❌ | ✅ | ❌ |
| Path Alias | `@mewtools/sdk` | ❌ | ✅ | ❌ |
| 本地包 | `@mewtools/plugin-sdk` | ✅ | ✅ | ✅ |
| NPM 包 | `@mewtools/plugin-sdk` | ✅ | ✅ | ✅ |

## 总结

创建独立的 SDK 包带来的好处：

✅ **专业**：像真正的框架一样
✅ **清晰**：`import from '@mewtools/plugin-sdk'`
✅ **版本控制**：可以独立发版
✅ **工具函数**：`definePlugin`, `usePluginStorage`
✅ **类型安全**：完整的 TypeScript 支持
✅ **文档**：可以独立文档和示例
✅ **开发体验**：自动补全、IntelliSense

要不要我立即实施这个方案？🚀
