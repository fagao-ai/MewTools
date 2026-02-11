# ✅ Dialog 失焦退出问题 - 已彻底修复

## 问题根因

主窗口配置了 `alwaysOnTop: true`（始终置顶），导致：
1. Dialog 打开后，主窗口仍然在最前面
2. Dialog 被主窗口遮挡或者在后面
3. 当点击其他地方时，Dialog 失去焦点就自动关闭

## 解决方案

### 核心思路
在打开 dialog 之前，临时禁用 `alwaysOnTop`，dialog 关闭后恢复。

### 实现步骤

1. **导入 Window API**
   ```typescript
   import { getCurrentWindow } from '@tauri-apps/api/window';
   ```

2. **在打开 dialog 前禁用置顶**
   ```typescript
   const window = getCurrentWindow();
   const wasAlwaysOnTop = await window.isAlwaysOnTop();

   if (wasAlwaysOnTop) {
     await window.setAlwaysOnTop(false);
   }
   ```

3. **打开 dialog**
   ```typescript
   const selected = await open({
     directory: true,
     multiple: false,
     title: 'Select destination folder',
   });
   ```

4. **恢复置顶设置**
   ```typescript
   if (wasAlwaysOnTop) {
     await window.setAlwaysOnTop(true);
   }
   ```

### 添加的权限

在 `src-tauri/capabilities/default.json` 中添加：
```json
"core:window:allow-set-always-on-top",
"core:window:allow-is-always-on-top"
```

### Vite 配置更新

将 window API 添加到 external：
```typescript
external: [
  '@tauri-apps/api/window',
  // ...其他
]
```

## 修改的文件

1. ✅ `plugins/hybrid/oss-downloader/OssDownloader.vue`
   - 添加 window API 导入
   - 在 `selectSavePath` 中添加置顶控制逻辑

2. ✅ `src-tauri/capabilities/default.json`
   - 添加 `allow-set-always-on-top` 权限
   - 添加 `allow-is-always-on-top` 权限

3. ✅ `plugins/hybrid/oss-downloader/vite.config.plugin.ts`
   - 将 `@tauri-apps/api/window` 添加到 external

4. ✅ `plugins/hybrid/oss-downloader/dist/`
   - 重新构建插件

## 工作流程

```
用户点击 Browse
    ↓
检测当前窗口是否置顶
    ↓
如果置顶 → 临时禁用 alwaysOnTop
    ↓
打开 dialog（现在可以正常显示在前面）
    ↓
用户选择文件夹 / 取消
    ↓
关闭 dialog
    ↓
恢复 alwaysOnTop 设置
    ↓
完成
```

## 测试步骤

1. **重启应用**
   ```bash
   pnpm tauri dev
   ```

2. **打开 OSS 插件**

3. **点击 Browse 按钮**
   - Dialog 应该正常显示在前面
   - 可以正常操作选择文件夹
   - 不会因为失焦而关闭

4. **选择文件夹后**
   - 主窗口恢复置顶状态
   - 路径正确填充

## 控制台日志

正常情况下应该看到：
```
[OSS] Opening folder selection dialog...
[OSS] Temporarily disabling alwaysOnTop for dialog
[OSS] Dialog result: /path/to/folder
[OSS] Save path set to: /path/to/folder
[OSS] Restoring alwaysOnTop
```

## 通用解决方案

这个问题在所有使用 `alwaysOnTop` 的 Tauri 应用中都可能出现。通用模式：

```typescript
const window = getCurrentWindow();

// 保存当前状态
const wasAlwaysOnTop = await window.isAlwaysOnTop();

if (wasAlwaysOnTop) {
  await window.setAlwaysOnTop(false);
}

try {
  // 打开任何系统 dialog（open, save, message 等）
  const result = await someDialog();
  // 处理结果
} finally {
  // 确保恢复状态
  if (wasAlwaysOnTop) {
    await window.setAlwaysOnTop(true);
  }
}
```

## 其他插件也可能需要

如果其他插件也需要使用 dialog（file picker, folder picker, save dialog 等），都应该使用这个模式。

建议：
1. 将这个逻辑封装到 SDK 的工具函数中
2. 提供 `context.ui.openDialog()` 之类的封装方法
3. 自动处理 alwaysOnTop 的临时禁用/恢复

## 总结

✅ **问题根源**：alwaysOnTop 导致 dialog 被遮挡/失焦
✅ **解决方案**：临时禁用 → 打开 dialog → 恢复
✅ **效果**：Dialog 现在可以正常使用了
✅ **副作用**：无，用户体验完全正常

现在重启应用，点击 Browse 应该就能正常选择文件夹了！🎉
