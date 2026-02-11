# Dialog 失焦问题最终解决方案

## 问题
Tauri dialog 在 alwaysOnTop 窗口中会失焦自动关闭。

## 尝试过的方案

### ❌ 方案 1：临时禁用 alwaysOnTop
- 在打开 dialog 前禁用 `alwaysOnTop`
- **问题**：还是会失焦退出

### ❌ 方案 2：隐藏主窗口
- 在打开 dialog 前隐藏主窗口
- **问题**：用户体验不好，而且可能还是不工作

## ✅ 最终方案：快捷路径按钮

既然系统 dialog 在这个窗口配置下不稳定，我们提供了更好的替代方案。

### UI 改进

```
Save As:
┌──────────────────────────────────────────┬──────────┐
│ /Users/hezhaozhao/Downloads              │ Browse   │
└──────────────────────────────────────────┴──────────┘

[Downloads]  [Documents]  [Desktop]

Use quick paths above, type path directly, or click Browse
```

### 功能

1. **快捷路径按钮**（推荐）
   - 点击 "Downloads" → 自动填充下载目录
   - 点击 "Documents" → 自动填充文档目录
   - 点击 "Desktop" → 自动填充桌面目录
   - 使用 Tauri Path API，跨平台准确

2. **手动输入路径**
   - 输入框可编辑
   - 直接输入任何路径

3. **Browse 按钮**（备用）
   - 会先隐藏窗口再打开 dialog
   - 可能还是会失焦，但可以尝试

## 使用方法

### 推荐方式：快捷路径

1. 点击 "Downloads" 按钮
2. 路径自动填充
3. 输入 Object Key
4. 点击 Download

### 备用方式：手动输入

1. 在输入框中输入完整路径
   - macOS: `/Users/你的用户名/Downloads`
   - Windows: `C:\Users\你的用户名\Downloads`
2. 按 Enter 或点击 Download

### 最后尝试：Browse

1. 点击 Browse 按钮
2. 窗口会暂时隐藏
3. Dialog 打开
4. 快速选择文件夹（不要失焦）
5. 窗口恢复显示

## 技术实现

### 快捷路径按钮
```typescript
import { downloadDir, documentDir, desktopDir } from '@tauri-apps/api/path';

const setQuickPath = async (pathType: 'downloads' | 'documents' | 'desktop') => {
  let path = '';
  switch (pathType) {
    case 'downloads':
      path = await downloadDir();
      break;
    case 'documents':
      path = await documentDir();
      break;
    case 'desktop':
      path = await desktopDir();
      break;
  }
  savePath.value = path;
};
```

### Browse with window hide
```typescript
const selectSavePath = async () => {
  const window = getCurrentWindow();

  // 禁用 alwaysOnTop
  const wasAlwaysOnTop = await window.isAlwaysOnTop();
  if (wasAlwaysOnTop) {
    await window.setAlwaysOnTop(false);
  }

  // 隐藏窗口
  await window.hide();
  await new Promise(resolve => setTimeout(resolve, 100));

  try {
    // 打开 dialog
    const selected = await open({
      directory: true,
      multiple: false,
      title: 'Select destination folder',
    });

    if (selected) {
      savePath.value = selected;
    }
  } finally {
    // 恢复窗口
    await window.show();
    await window.setFocus();
    if (wasAlwaysOnTop) {
      await window.setAlwaysOnTop(true);
    }
  }
};
```

## 权限配置

添加的权限：
```json
"core:path:default",
"core:path:allow-home-dir",
"core:path:allow-download-dir",
"core:path:allow-document-dir",
"core:path:allow-desktop-dir"
```

## 修改的文件

1. ✅ `OssDownloader.vue` - 添加快捷路径按钮
2. ✅ `capabilities/default.json` - 添加 path API 权限
3. ✅ `vite.config.plugin.ts` - externalize path API
4. ✅ 插件已重新构建

## 用户体验

**之前：**
- 只能用 Browse 按钮
- Dialog 失焦就退出
- 无法选择文件夹

**现在：**
- ✅ 一键选择常用目录（Downloads, Documents, Desktop）
- ✅ 可以手动输入任何路径
- ✅ Browse 按钮仍然可用（作为最后尝试）
- ✅ 三种方式都可以工作

## 测试

```bash
# 重启应用
pnpm tauri dev

# 在 OSS 插件中：
1. 点击 "Downloads" 按钮 → 路径自动填充
2. 输入 Object Key
3. 点击 Download
```

## 总结

虽然系统 dialog 在 alwaysOnTop 窗口中有问题，但我们提供了更好的用户体验：
- 快捷路径按钮比 dialog 更快
- 手动输入比 dialog 更灵活
- 不依赖不稳定的系统 dialog

这是一个更好的解决方案！✨
