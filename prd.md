i# 产品需求文档（PRD）：Mewtools 轻量级原生效率启动器与插件兼容架构

## 1. 产品背景与核心目标

* **产品名称**：Mewtools
* **产品定位**：基于 Rust 与 `nsh`（Native Shell）构建的跨平台原生效率启动器（Launcher），对标 uTools / ZTools 的交互体验与插件生态，彻底摒弃 Electron 运行时。
* **核心量化指标**：
* **极低内存常驻**：空载常驻内存 ≤ 25MB（未挂载 Webview 插件时），Webview 插件退出并释放后内存回落至基准线。
* **毫秒级响应**：全局快捷键唤起主窗口延迟 ≤ 15ms，本地应用与插件关键字检索耗时 ≤ 5ms。
* **高生态兼容**：零修改直接兼容 ≥ 80% 的存量 uTools / ZTools 纯前端及基础系统交互类插件。



---

## 2. 系统总体架构与工程规范

Mewtools 采用 **“原生外壳 + 按需系统 Webview + 懒加载 JS Sidecar”** 的三层解耦架构：

### 2.1 三层架构职责

1. **Layer 1：原生宿主层（Rust + `nsh`）**
* 负责全局快捷键注册、无边框悬浮主窗口、顶部搜索框（Main Input / Sub Input）、原生列表视图（List Mode）、本地隔离数据库（`redb`）及操作系统底层能力（剪贴板、模拟按键、窗口焦点与高度调度、本地应用扫描）。


2. **Layer 2：前端视图容器层（OS Native Webview）**
* 按需实例化与销毁：macOS 调用 `WKWebView`，Windows 调用 `WebView2`，Linux 调用 `WebKitGTK`。
* 仅当用户进入“界面型插件”时动态创建并嵌入主窗口搜索框下方区域；退出插件或主窗口隐藏超时后立即销毁实例释放资源。


3. **Layer 3：扩展宿主桥接层（Extension Host Bridge / Sidecar）**
* 仅当插件 `plugin.json` 声明了 `preload` 字段时，按需拉起轻量级 JS 运行时（优先检测本地 `bun`，回退至 `node`），通过本地 IPC 通道与 Rust 主进程通信。



### 2.2 全局协议与目录规范

* **自定义 Webview 资源协议**：`mewtools-plugin://<plugin-id>/`（拦截请求并直接从本地插件目录安全读取静态资源，避免本地 HTTP 端口冲突与安全暴露）。
* **全局 JS 桥接对象**：Webview 初始化脚本统一挂载主对象 `window.mewtools`，并同步挂载只读兼容代理 `window.utools` 与 `window.ztools` 指向同一桥接实例。
* **本地文件系统布局**：
* 插件安装目录：`~/.mewtools/plugins/<plugin-id>/`
* 插件隔离数据库：`~/.mewtools/data/db.redb`
* Sidecar 通信端点：`~/.mewtools/run/sidecar.sock`（Windows：`\\.\pipe\mewtools-sidecar`）


* **Rust Workspace 拆包设计**：
* `mewtools-core`：核心领域模型、`plugin.json` 解析器、关键字/拼音倒排索引、窗口与插件状态机。
* `mewtools-bridge`：JSON-RPC 协议定义、JS 注入垫片生成器、`redb` 文档存储引擎、Sidecar 进程生命周期管理。
* `mewtools-platform`：跨平台系统能力封装（全局快捷键、剪贴板、模拟键鼠、应用列表扫描）。
* `mewtools-ui`：基于 `nsh` 的无边框悬浮窗、原生列表组件、OS 原生 Webview 子视图挂载与尺寸联动。



---

## 3. 核心功能模块与规格

### 3.1 窗口交互状态机（Rust + `nsh` 原生渲染）

1. **启动器默认态（Launcher Mode）**
* 全局快捷键（默认 `Option+Space` / `Alt+Space`）唤起无边框居中悬浮窗并自动聚焦顶部输入框。
* 实时聚合检索本地应用、内置快捷计算器、已安装插件关键字（`features[].cmds`）及剪贴板历史。


2. **原生列表插件态（List Mode）**
* 针对纯列表交互型插件（如书签检索、进程管理、翻译候选），不创建 Webview 实例，直接通过 IPC 接收结构化列表数据，由 **`nsh` 原生列表组件**绘制，支持上下方向键导航与回车确认。


3. **Webview 面板态（Webview Mode）**
* 顶部保留搜索栏（自动切换为插件的 `SubInput` 代理），下方区域动态嵌入系统原生 Webview。
* 支持插件调用 `setExpendHeight(height)` 动态调整展开高度，`nsh` 主窗口与 Webview 子视图同步平滑变更尺寸。



### 3.2 插件加载与协议解析引擎

* **Manifest 兼容**：完整解析标准 `plugin.json` 字段（`pluginName`、`description`、`main`、`preload`、`logo`、`features[].code`、`features[].cmds`）。
* **Document-Start 脚本注入**：在 Webview 加载页面 DOM 之前（`add_user_script` / `AddScriptToExecuteOnDocumentCreated`），注入全局桥接脚手架，建立前端 Promise 回调池与原生 IPC 通道。

### 3.3 插件兼容 API 垫片（MVP 核心清单）

MVP 阶段优先实现覆盖 80% 存量插件的最高频 15 个 API：

| 模块分类 | API 签名 | Rust 宿主底层实现方案 |
| --- | --- | --- |
| **生命周期与输入** | `onPluginEnter` / `onPluginOut`<br>

<br>`setSubInput` / `removeSubInput` | Rust 主进程监听插件激活与顶部输入框变更事件，通过 Webview `evaluate_script` 派发回调。 |
| **窗口控制** | `hideMainWindow` / `showMainWindow`<br>

<br>`setExpendHeight(height)`<br>

<br>`outPlugin()` | 直接调用 `nsh` 窗口控制接口调整可见性、窗口高度及销毁当前 Webview 视图。 |
| **本地文档数据库** | `db.put` / `db.get` / `db.remove`<br>

<br>`db.allDocs` / `dbStorage.*` | 基于 `redb` 按 `plugin_id` 隔离 Table，实现兼容 PouchDB 结构的 `_id` / `_rev` 文档存储。 |
| **剪贴板与输入模拟** | `copyText` / `copyImage` / `copyFile`<br>

<br>`getCopyedFiles`<br>

<br>`simulateKeyboardTap` | 使用 `arboard` 处理剪贴板读写，使用 `enigo` 模拟跨平台键盘组合键，实现“选中即粘贴”闭环。 |
| **系统调度与通知** | `shellOpenExternal` / `shellOpenPath`<br>

<br>`shellShowItemInFolder`<br>

<br>`showNotification` | 调用 `open` crate 唤起系统默认应用/文件管理器，调用操作系统原生通知中心。 |

### 3.4 `preload.js` 沙箱与 Sidecar 机制

* **纯前端插件（无 `preload`）**：直接运行于系统原生 Webview 中，零外部进程依赖。
* **系统能力插件（含 `preload`）**：
1. Rust 宿主按需拉起 Sidecar 子进程，执行轻量加载器 `runtime/preload-host.js` 加载目标插件的 `preload.js`。
2. Webview 注入层代理 `window.preload` 对象，方法调用序列化为 JSON-RPC 请求发送至 Rust 宿主并转发至 Sidecar，异步返回执行结果。
3. Sidecar 支持闲置超时自动回收（默认 5 分钟无调用自动退出），兼顾连续使用体验与系统资源释放。



---

## 4. 非功能性需求与关键技术约束

* **按键与焦点路由规范**：当原生 Webview 嵌入 `nsh` 主窗口时，统一拦截并规范 `Esc` 键行为——若插件内部未消费该事件，首次按下 `Esc` 清空 `SubInput`，再次按下直接退出当前插件并返回 Launcher 搜索态。
* **系统主题自适应**：监听操作系统浅色/深色主题变化，同步更新 `nsh` 原生界面主题色，并通过 `isDarkColors()` API 与注入 CSS 变量通知插件视图实时切换。

---

## 5. 分期实施路线图（Milestones）

* **Phase 1：Mewtools 原生外壳与核心索引（Week 1 - 2）**
* 初始化 `mewtools` Rust Workspace，完成基于 `nsh` 的无边框悬浮窗、全局快捷键唤起与本地应用/插件关键字检索。
* 实现 `plugin.json` 解析器与原生 List Mode 渲染。


* **Phase 2：原生 Webview 挂载与基础垫片（Week 3 - 4）**
* 打通 `mewtools-plugin://` 自定义协议与 WKWebView / WebView2 子视图嵌入及高度动态联动。
* 完成生命周期、`SubInput`、`dbStorage`、剪贴板等 MVP API 垫片，跑通首批纯前端插件。


* **Phase 3：Preload Sidecar 与完整生态闭环（Week 5 - 6）**
* 接入 Bun/Node Sidecar 进程与 JSON-RPC 代理，兼容带本地文件读写与命令行调用的进阶插件。
* 补齐原生截图接口（`screenCapture`）与模拟粘贴链路。
