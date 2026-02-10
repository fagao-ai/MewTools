# MewTools 使用指南

## 🚀 启动应用

```bash
pnpm tauri dev
```

## 💡 如何使用

### 方式 1: 快捷键（推荐）

1. 确保 MewTools 窗口获得焦点（点击窗口或使用 Cmd+Tab 切换）
2. 按 `Cmd+K` (Mac) 或 `Alt+K` (Windows/Linux)
3. 输入关键词搜索插件
4. 使用方向键选择，按 Enter 激活

### 方式 2: 直接搜索

应用启动后会显示搜索框，直接输入关键词即可。

## 🎯 窗口特性

- **始终置顶**: 窗口保持在所有应用最前面，方便快速访问
- **快速切换**: 使用 Cmd+Tab (Mac) 或 Alt+Tab (Windows) 快速切换到 MewTools
- **自动聚焦**: 启动时自动获得键盘焦点

## ⌨️ 全部快捷键

| 快捷键 | 功能 |
|--------|------|
| `Cmd+K` / `Alt+K` | 切换启动器显示/隐藏 |
| `↑` / `↓` | 上下导航插件列表 |
| `Enter` | 选择并激活插件 |
| `Esc` | 关闭启动器或退出插件 |

## 🔌 内置插件关键词

| 插件 | 关键词 | 功能 |
|------|--------|------|
| 🧮 Calculator | `calc`, `calculator`, `math` | 计算器 |
| 🎨 Color Picker | `color`, `hex`, `rgb` | 颜色选择器 |
| 📝 JSON Formatter | `json`, `format` | JSON 格式化 |
| 🔐 Base64 Tool | `base64`, `encode` | Base64 编解码 |
| 🆔 UUID Generator | `uuid`, `guid` | UUID 生成器 |
| #️⃣ Hash Generator | `hash`, `sha256` | 哈希生成器 |
| 🔢 Hashids Tool | `hashids`, `id` | ID 编解码（URL 友好） |
| ✏️ Text Tools | `text`, `case` | 文本工具 |

## 🐛 常见问题

### Q: 快捷键不工作？
**A**: 确保 MewTools 窗口已获得焦点。点击窗口或使用 Cmd+Tab 切换到应用。

### Q: 找不到插件？
**A**: 检查控制台输出，应该显示 "Discovered 7 plugins"。如果是 0，检查 `plugins/frontend/` 目录。

### Q: 如何开发自己的插件？
**A**: 参考 `plugins/frontend/example-calculator/` 示例，创建自己的插件目录和文件。

## 🔧 开发提示

- 插件修改后需要重启应用才能生效
- 查看浏览器控制台 (Cmd+Option+I) 可以看到详细日志
- 插件加载失败会在控制台显示错误信息

## 📝 开发自己的插件

想创建自己的插件？查看详细的开发指南：

**👉 [插件开发指南](./PLUGIN_DEVELOPMENT.md)**

包含：
- 快速开始教程
- 完整示例（倒计时插件）
- 实用工具函数
- 最佳实践和调试技巧

简单步骤：
```bash
# 1. 创建插件目录
mkdir plugins/frontend/my-plugin

# 2. 创建 plugin.json 和 index.ts
# 3. 创建 Vue 组件
# 4. 重启应用即可
pnpm tauri dev
```
