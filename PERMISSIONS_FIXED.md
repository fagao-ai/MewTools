# ✅ 权限问题已修复

## 问题

```
Error: store.get not allowed.
Permissions associated with this command: store:allow-get, store:default
```

## 原因

Tauri 2.0 采用了更严格的权限系统，需要在 `capabilities/default.json` 中明确声明每个插件的权限。

## 解决方案

已在 `src-tauri/capabilities/default.json` 中添加以下权限：

### Store 插件权限 ✅
```json
"store:default",
"store:allow-get",
"store:allow-set",
"store:allow-delete",
"store:allow-has",
"store:allow-keys",
"store:allow-entries",
"store:allow-save",
"store:allow-clear"
```

### Dialog 插件权限 ✅
```json
"dialog:allow-open",
"dialog:allow-save"
```

## 权限说明

| 权限 | 说明 |
|------|------|
| `store:default` | Store 插件默认权限集 |
| `store:allow-get` | 允许读取配置 |
| `store:allow-set` | 允许设置配置 |
| `store:allow-delete` | 允许删除配置 |
| `store:allow-has` | 允许检查配置是否存在 |
| `store:allow-keys` | 允许获取所有键 |
| `store:allow-entries` | 允许获取所有条目 |
| `store:allow-save` | 允许保存到磁盘 |
| `store:allow-clear` | 允许清空所有配置 |
| `dialog:allow-open` | 允许打开文件对话框 |
| `dialog:allow-save` | 允许保存文件对话框 |

## 现在可以使用的 API

```typescript
// ✅ 现在这些都可以正常工作了
await context.storage.get('key');        // store:allow-get
await context.storage.set('key', value); // store:allow-set
await context.storage.delete('key');     // store:allow-delete
await context.storage.has('key');        // store:allow-has
await context.storage.keys();            // store:allow-keys
await context.storage.getAll();          // store:allow-entries
await context.storage.clear();           // store:allow-clear

// Dialog API
import { open } from '@tauri-apps/plugin-dialog';
await open({ directory: true });        // dialog:allow-open
```

## 重新启动应用

```bash
# 如果应用正在运行，先停止它（Ctrl+C）
# 然后重新启动
pnpm tauri dev
```

## Tauri 2.0 权限系统

### 为什么需要权限？
- 🔒 **安全性**：防止恶意代码访问敏感 API
- 🎯 **最小权限原则**：只授予必要的权限
- 📝 **明确性**：清楚地知道应用使用了哪些功能

### 权限文件位置
```
src-tauri/
  capabilities/
    default.json      # 主窗口权限配置
    mobile.json       # 移动端权限（如果有）
```

### 如何添加新权限

当使用新的 Tauri 插件时：

1. **安装插件**
   ```bash
   pnpm add @tauri-apps/plugin-xxx
   ```

2. **在 Cargo.toml 添加依赖**
   ```toml
   tauri-plugin-xxx = "2"
   ```

3. **在代码中初始化**
   ```rust
   .plugin(tauri_plugin_xxx::init())
   ```

4. **在 capabilities/default.json 添加权限** ✅
   ```json
   "xxx:default",
   "xxx:allow-something"
   ```

### 常见插件权限

```json
// Clipboard
"clipboard-manager:allow-read-text",
"clipboard-manager:allow-write-text",

// Dialog
"dialog:allow-open",
"dialog:allow-save",

// Store
"store:default",
"store:allow-get",
"store:allow-set",

// Global Shortcut
"global-shortcut:allow-register",
"global-shortcut:allow-unregister",

// Window
"core:window:allow-show",
"core:window:allow-hide"
```

## 调试权限问题

### 1. 查看错误信息
错误会明确告诉你需要什么权限：
```
Error: store.get not allowed.
Permissions associated with this command: store:allow-get
```

### 2. 查看可用权限
Tauri CLI 会在编译时生成权限 schema：
```bash
cat src-tauri/gen/schemas/desktop-schema.json
```

### 3. 逐个添加权限
不确定需要哪些权限时，可以先添加 `default` 权限集：
```json
"store:default"
```

然后根据错误提示逐个添加：
```json
"store:allow-get",
"store:allow-set"
```

## 安全最佳实践

### ✅ 推荐做法
```json
// 只添加需要的权限
"store:allow-get",
"store:allow-set"
```

### ❌ 不推荐
```json
// 不要授予所有权限
"store:allow-*"  // 这样不安全
```

### 🎯 按需授权
根据插件功能，只授予必要的权限：

**只读插件：**
```json
"store:allow-get",
"store:allow-has"
```

**配置管理插件：**
```json
"store:allow-get",
"store:allow-set",
"store:allow-delete"
```

**完整功能插件：**
```json
"store:default",
"store:allow-get",
"store:allow-set",
"store:allow-delete",
"store:allow-clear"
```

## 总结

✅ **权限已配置**
✅ **Store API 可用**
✅ **Dialog API 可用**

现在重新启动应用，所有功能都应该正常工作了！

```bash
pnpm tauri dev
```
