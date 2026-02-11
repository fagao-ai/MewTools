# OSS 插件 Dialog 卡住问题诊断

## 问题现象

在 OSS 插件中点击"Browse"按钮选择文件夹时，应用卡住，显示 `ipc://localhost/plugin%3Adialog%7Copen`

## 可能的原因

### 1. macOS 权限问题
macOS 可能需要额外的文件夹访问权限。

### 2. 窗口焦点问题
主窗口使用了特殊配置（transparent、alwaysOnTop、decorations: false），可能影响 dialog 显示。

### 3. Tauri Dialog API 异步问题
Dialog API 调用可能在某些情况下没有正确返回。

## 解决方案

### 方案 1：检查系统权限（推荐先尝试）

#### macOS
1. 打开 **系统设置** > **隐私与安全性** > **文件和文件夹**
2. 确保 MewTools 有访问文件夹的权限
3. 如果没有，添加权限后重启应用

### 方案 2：重启应用

```bash
# 停止当前应用
# 重新启动
pnpm tauri dev
```

### 方案 3：使用替代方案 - 手动输入路径

我可以为 OSS 插件添加一个手动输入路径的选项，作为 dialog 的备选方案。

### 方案 4：检查开发者控制台

打开开发者控制台（Cmd+Option+I 或 F12），查看是否有更详细的错误信息：

```javascript
// 应该看到这些日志
[OSS] Opening folder selection dialog...
[OSS] Dialog result: ...
```

### 方案 5：尝试不同的 Dialog API 参数

我已经在代码中添加了更详细的日志。如果还是卡住，可以尝试修改 dialog 调用参数。

## 临时解决方案：手动输入路径

如果 dialog 一直卡住，我可以添加一个功能让你直接输入路径。需要吗？

## 调试步骤

1. **重新启动应用**
   ```bash
   pnpm tauri dev
   ```

2. **打开开发者控制台** (Cmd+Option+I)

3. **点击 OSS 插件的 Browse 按钮**

4. **查看控制台输出**
   - 应该看到 `[OSS] Opening folder selection dialog...`
   - 如果卡住，查看是否有错误信息
   - 注意是否有权限相关的警告

5. **检查系统日志**（macOS）
   ```bash
   log stream --predicate 'process == "mewtools-app"' --level debug
   ```

## 已添加的改进

✅ 添加了详细的控制台日志
✅ 添加了错误提示显示给用户
✅ 捕获并显示具体的错误信息

## 下一步

请尝试：
1. 重启应用
2. 查看开发者控制台的日志
3. 告诉我看到了什么错误信息

如果还是不行，我可以：
1. 添加手动输入路径的功能
2. 使用不同的文件夹选择方式
3. 创建一个诊断工具来检测权限问题
