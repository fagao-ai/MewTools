# Mewtools

基于 [Native Shell (nsh)](https://nsh.dev) 的跨平台原生效率启动器，兼容 uTools / ZTools 插件。

## 架构

- **原生外壳**：Rust + nsh，AppKit / Win32 / GTK 4 原生渲染
- **插件系统**：解析 `plugin.json`，List Mode + Webview Mode
- **本地回环服务**：通过随机端口与令牌加载插件页面、处理同步 preload 调用和事件长轮询
- **兼容 API**：`window.mewtools` / `window.utools` / `window.ztools`
- **Sidecar**：preload.js 按需拉起 Bun/Node，支持同步调用、异步 Promise、回调与事件
- **持久化**：`redb` 文档数据库，支持文档、键值存储与附件，按插件隔离

## 开发

搜索使用 `pinyin-pro`（与 ZTools 前端同版本），由 pnpm 管理；首次运行或跑测试/类型检查前先安装依赖（CI 使用 pnpm 10 与 Node 22）：

```sh
pnpm install
nsh run --target macos
nsh run --target windows
nsh run --target linux
```

插件放在 `~/.mewtools/plugins/<plugin-id>/`，首次运行后示例插件会出现在启动器里。启动时会自动把 `~/.ztools/plugins/*.asar` 导入并解包到该目录，解包后的插件可直接在启动器中搜索到。全局快捷键默认为 `Alt+Space`。

## 设置与插件管理

- 设置窗口采用 ZTools 风格左侧导航（通用设置 / 快捷指令 / 已安装插件 / 插件市场 / 关于），右侧为可滚动内容区
- 启动器右上角保留设置按钮，进入设置后可从左侧导航进入「已安装插件」「插件市场」
- 也可从托盘菜单「插件管理… / 插件市场… / 设置…」或启动器搜索「插件管理」「插件市场」「设置 / settings」进入
- 外观设置：跟随系统 / 浅色 / 深色主题，以及翠绿、天蓝、紫罗兰、暖橙、朱红、樱花粉 6 种主题色，修改后立即生效
- 自定义启动器快捷键（默认 `Alt+Space`）与超级面板快捷键（默认 `Alt+Shift+Space`），注册失败或互相冲突时会提示并保留原快捷键
- 在「快捷指令」页为任意插件指令绑定全局快捷键，触发时直接进入插件
- 开机启动开关、应用数据目录入口
- 「已安装插件」参考 ZTools：全部 / 运行中 / 更新分组、搜索、卡片列表、插件详情与指令列表，支持启用/禁用、局部更新、批量更新、清理数据、打开目录、卸载和导入本地 `.zpx / .zip / .asar` 插件包
- 「插件市场」对接 ZTools 插件市场：Banner、插件分类、排行榜、最新发布、探索发现、两列插件卡片、搜索、分类下钻、插件详情，以及安装 / 取消下载 / 覆盖更新 / 打开 / 卸载
- 市场安装优先使用 `.zpx`（Brotli/Gzip 压缩 ASAR），回退 `.zip`；覆盖更新会保留插件数据，平台不兼容的插件会标记为不可安装
- 市场数据缓存在本机，离线时自动降级显示上次缓存，并可在页面内刷新

## 快捷指令

- 在设置窗口「快捷指令」页输入快捷键并选择插件指令，即可在任意应用中直接触发
- 触发时 `onPluginEnter` 的 `from` 为 `"hotkey"`；若指令类型为 `over` / `regex` / `files` / `img` / `window`，会自动捕获选中文本、剪贴板或当前窗口并作为 payload 传入
- 快捷键与启动器、超级面板或其他快捷指令冲突，或被系统占用时会拒绝绑定并提示原因

## 外观

- 在设置窗口「通用」页切换主题模式：跟随系统、浅色、深色
- 支持 6 种主题色，同步应用到启动器、设置窗口、超级面板和插件主题判断
- 插件的 `isDarkColors()` / `getThemeInfo` 与 `onThemeChange` 会跟随应用主题实时更新

## 超级面板

- 默认按 `Alt+Shift+Space` 呼出，也可从托盘菜单「超级面板」打开；面板出现在鼠标附近，失焦或按 `Esc` 自动关闭
- 自动捕获上下文：优先模拟 `Cmd/Ctrl+C` 读取当前选中文本，其次读取剪贴板文件、图片、文本，并记录当前活动窗口
- 自动匹配已启用插件的 `over` / `regex` / `files` / `img` / `window` 指令，支持输入关键词过滤、上下键选择、回车打开
- 选中指令后以对应 payload 进入插件，`onPluginEnter` 的 `from` 为 `"panel"`

## 检查与测试

```sh
nsh check
nsh test
```

## ZTools 兼容性

兼容 API 清单与扫描方式见 [`docs/ztools-compatibility.md`](./docs/ztools-compatibility.md)。可用下面的命令扫描一批本地插件：

```sh
node scripts/scan-ztools-compat.mjs /path/to/plugins
```

## 打包

```sh
nsh package --target macos
nsh package --target windows
nsh package --target linux
```

## 发布

仓库内置 `.github/workflows/release.yml`，推送 `v*` 标签会自动构建并创建 GitHub Release：

```sh
git tag v0.2.0
git push origin v0.2.0
```

- macOS：Universal（Apple Silicon + Intel）`.dmg` 安装镜像 + `.zip` 便携包，ad-hoc 签名
- Windows：`-setup.exe` 安装程序 + `.zip` 便携包
- Linux：`.AppImage`、`.deb`、`.rpm` 安装包 + `.tar.gz` 便携包（x86_64）
- 也支持在 GitHub Actions 页面手动运行 `Release` 工作流；填写 `tag` 会发布 Release，留空只构建工作流产物
- 如果组织关闭了 GitHub Actions 写权限导致 `GITHUB_TOKEN` 无法创建 Release，请在仓库 Secrets 中配置 `RELEASE_TOKEN`（需要 `contents: write` 权限的 PAT），工作流会优先使用它

## 目录

- `App.tsx` — 入口
- `src/ui/` — 组件（SearchBar、ResultList、PluginPanel、SuperPanel、CommandShortcutsTab、InstalledPluginsTab、PluginMarketTab）
- `src/core/` — 状态、搜索、插件加载、桥接
- `ext/mewtools-native/` — Rust 原生模块
- `plugins/` — 示例插件
- `runtime/preload-host.js` — Sidecar 运行时
- `runtime/plugin-bridge.js` — 注入插件 WebView 的 uTools/ZTools 兼容桥接脚本
