# ZTools / uTools 插件兼容说明

Mewtools 在 WebView 注入 `window.mewtools`，并同时挂载可扩展别名 `window.utools` 与 `window.ztools`。插件页面由本机回环服务加载，随机端口与路径令牌避免被其他本地页面直接访问。

## ZTools 插件导入

- 启动时自动扫描 `~/.ztools/plugins/*.asar`，解析 ASAR 头并把打包/未打包文件解包到 `~/.mewtools/plugins/<name>/`
- 用 `.mewtools-asar.json` 记录来源文件、大小与修改时间，源包未变化时跳过重复解包
- 支持 `<archive>.asar.unpacked` 侧载文件；已存在且不是导入生成的插件目录不会被覆盖
- 优先使用 `plugin.json` 的 `title` 作为展示名，`name` 作为插件 ID
- 也可直接把 `.asar` 放进 `~/.mewtools/plugins/`，下次启动自动解包

## ZTools 插件市场

- 设置窗口提供 ZTools 风格的「已安装插件」和「插件市场」两个页面；启动器搜索「插件市场」与托盘菜单也可直达
- 市场接口对接 `https://z-tools.top/api/market`：聚合插件列表、Banner、分类、最新发布、排行榜和推荐插件
- 支持市场首页、分类下钻、搜索结果、两列插件卡片和插件详情页，按当前平台（macOS / Windows / Linux）过滤不兼容插件
- 安装时通过 `/plugins/download` 获取下载地址，优先下载 `.zpx`（Brotli/Gzip 压缩 ASAR），失败时回退 `.zip`；同时支持导入本地 `.zpx / .zip / .asar` 包
- `.zpx` 解压后复用 ASAR 解包器；`.zip` 解包会校验路径穿越、符号链接和体积上限
- 安装与升级写入 `~/.mewtools/plugins/<id>/`，同名插件采用备份替换并保留插件数据；版本比较支持语义化数字段与预发布后缀
- 市场目录缓存到 `redb`，离线时降级使用缓存；已安装插件页会据此显示可更新数量、单插件更新和全部更新

## 已实现 API

### 生命周期与输入

- `onPluginEnter` / `onPluginReady` / `onPluginOut` / `onPluginDetach`
- `onMainPush(callback, selectCallback?)`：声明了 `features[].mainPush` 的插件在后台预加载，输入匹配指令时动态返回结果；选中结果调用 `selectCallback`，返回 `true` 时带着 `option` 进入插件
- `onThemeChange` / `isDarkColors` / `getThemeInfo`：跟随应用外观设置（跟随系统 / 浅色 / 深色）实时切换
- `setSubInput` / `removeSubInput` / `setSubInputValue`
- `subInputFocus` / `subInputBlur` / `subInputSelect`

### 窗口

- `hideMainWindow` / `showMainWindow`
- `setExpendHeight` / `outPlugin` / `hidePlugin`
- `getWindowType`（主窗口返回 `main`，子窗口返回 `browser`）/ `getWebContentsId`
- `createBrowserWindow(url, options?, callback?)`：创建原生子窗口加载插件内页面，支持窗口显示/隐藏/关闭/聚焦/最小化/最大化/全屏/位置尺寸/标题/置顶等常用方法，`callback` 在页面加载完成时触发
- `sendToParent(channel, ...args)`：子窗口向父窗口发送消息；父窗口通过 preload 的 `electron.ipcRenderer.on(channel, ...)` 接收，子窗口也可接收父窗口 `win.webContents.send(channel, ...)`
- `hideMainWindowPasteText` / `hideMainWindowPasteImage` / `hideMainWindowPasteFile` / `hideMainWindowTypeString`
- `redirect(label, payload?)`：按指令或 `[插件标题, 指令名]` 跳转，多个同名指令时回到搜索页筛选
- 窗口命令：支持 `features[].cmds` 的 `window` 类型，按当前/前一个活动窗口的 `app`、`bundleId`、`className`、`title` 匹配并传入窗口信息

### 数据

- 同步 `db.put` / `db.get` / `db.remove` / `db.post` / `db.bulkDocs` / `db.info` / `db.allDocs`
- `db.allDocs(prefix)` 按前缀过滤，`db.allDocs([ids])` 按文档 ID 集合读取
- `db.postAttachment(id, attachment, type)` / `db.getAttachment(id)` / `db.getAttachmentType(id)`
- PouchDB 风格扩展：`db.putAttachment(docId, attachmentId, attachment, type)` / `db.removeAttachment(docId, attachmentId)`
- 附件支持 `Uint8Array`、`ArrayBuffer`、`Buffer`、base64 字符串；异步 `db.promises.postAttachment` 额外支持 `Blob`
- 异步 `db.promises.*` 覆盖全部文档与附件 API
- 同步 `dbStorage.setItem` / `dbStorage.getItem` / `dbStorage.removeItem`
- 同步 `dbCryptoStorage.setItem` / `dbCryptoStorage.getItem` / `dbCryptoStorage.removeItem`：按插件与设备密钥使用 AES-256-GCM 加密落盘
- 动态 Feature：`getFeatures(codes?)` / `setFeature(feature)` / `removeFeature(code)`，按插件隔离持久化，修改后自动参与启动器搜索；静态与动态 Feature 均按 `platform` 过滤
- 按插件隔离：`plugin/<id>/doc`、`plugin/<id>/storage` 与 `plugin/<id>/attachment`
- `_rev` 使用 PouchDB 风格字符串（如 `2-1a2b3c4d...`），兼容旧版数字 `_rev` 自动迁移

### 剪贴板与输入

- `copyText` / `copyImage` / `copyFile` / `copyFiles`
- `getCopyedFiles`（`{ path, isDirectory, isFile, name }[]`）
- `getCopyedImage`
- `simulateKeyboardTap` / `pasteText`
- `simulateMouseMove(x, y)` / `simulateMouseClick(x?, y?)` / `simulateMouseDoubleClick(x?, y?)` / `simulateMouseRightClick(x?, y?)`
- `simulateMouseScroll(deltaX, deltaY)`（Mewtools 扩展）

### 文件与系统

- 同步 `showOpenDialog` / `showSaveDialog`（直接调用系统原生阻塞对话框，返回数组或路径字符串）
- `selectFile` / `selectFiles` / `selectDirectory` / `selectFolder` / `pickFiles`
- `shellOpenExternal` / `shellOpenPath` / `shellOpenWithDefaultApp`
- `shellShowItemInFolder` / `shellTrashItem` / `shellBeep`
- `getAppName` / `getAppVersion` / `getAppId` / `getAppPath` / `getPath`
- `getPath("pluginData")` / `getPath("module")` / `getPath("home")` / `getPath("downloads")` 等标准目录
- `getNativeId`（稳定的 32 位十六进制设备标识）
- `getUser`（未登录返回 `null`） / `isPurchasedUser`（返回 `false`）
- `isDev` / `isMacOS` / `isWindows` / `isLinux`
- `getSystemInfo` / `getCurrentFolderPath` / `readCurrentFolderPath`
- `readCurrentFolderPath` 返回 Promise；`readCurrentBrowserUrl` 支持 macOS 主流浏览器与 Windows UI Automation，其余平台返回空串
- `getPathForFile`（WebView 的 `File` 对象若带 `path` 或 `webkitRelativePath` 则返回，否则返回空字符串）
- `getFileIcon`（同步返回 Data URL）
- `findInPage(text, options?)` / `stopFindInPage(action?)` / `onFindInPageResult(callback)` / `offFindInPageResult(callback?)`
- `showNotification` / `notify`

### 屏幕

- `screenCapture`（异步返回 PNG Data URL，callback 首个参数为图片 Data URL，与 ZTools/uTools 一致）
- `screenColorPick`（返回 `{ hex, rgb, r, g, b }`，支持 callback）
- `getCursorScreenPoint`
- `getPrimaryDisplay` / `getAllDisplays` / `getDisplayNearestPoint` / `getDisplayMatching`
- Electron 风格的显示器对象：`bounds` / `workArea` 均为 `{ x, y, width, height }`，并带 `scaleFactor`、`workAreaSize` 等字段
- `dipToScreenPoint` / `screenToDipPoint` / `dipToScreenRect` / `screenToDipRect`

### Preload Sidecar

- preload 运行在独立 Bun/Node Sidecar 中，按插件隔离并支持死亡重启
- `window.<exposed>` 对象会在页面脚本执行前注入，支持同步返回值、异步 Promise 与函数返回值
- 回调参数与进度回调通过事件通道回传；`onPluginEnter` / `onPluginOut` 会同步分发给 preload
- 提供最小 `window.ztools` / `utools` 兼容对象，包括 `getPath`（含 `pluginData` / `module`）、同步 `dbStorage` / `dbCryptoStorage`、动态 Feature、页面内查找、剪贴板、对话框、屏幕捕获、显示器信息和 `onPluginEnter/Out`
- 提供最小 `electron.clipboard` / `webUtils` / `ipcRenderer`（`on` / `once` / `off` / `sendTo` / `send`）适配；preload 自己挂到 `ztools` 上的扩展（例如 `ztools.shell.exec`）也会暴露给页面
- `window.preload.<method>(...args)` 仍保留，转发到 preload 模块导出或同名全局方法
- 长任务通过请求 ID 多路复用，下载等异步操作运行期间仍可并发调用 `cancel()` 等控制方法

### 特性与匹配指令

- 文本指令：`cmds` 中的字符串或 `{ type: "text", label }`，payload 为命令后的剩余输入
- `regex`：支持 `/pattern/flags` 与 `minLength`，payload 为完整匹配文本
- `files`：自动读取剪贴板文件，支持 `fileType`、`extensions`、`match`、`minLength`、`maxLength`
- `img`：自动读取剪贴板图片，payload 为 Base64 Data URL
- `over`：使用剪贴板文本或输入文本，支持 `exclude`、`minLength`、`maxLength`
- `window`：读取当前/前一个活动窗口，支持 `match.app`、`match.className` / `match.class`、`match.title`
- `platform`：Feature 可声明单个平台或平台数组，按当前系统过滤
- `onPluginEnter` 回调收到 `{ code, type, payload, from }`

### 超级面板

- 全局快捷键默认 `Alt+Shift+Space`，可在设置中修改，也可从托盘菜单「超级面板」打开
- 触发时优先模拟 `Cmd/Ctrl+C` 捕获选中文本，再回退到剪贴板文件、图片、文本和当前活动窗口
- 自动匹配已启用插件的 `over` / `regex` / `files` / `img` / `window` 指令，按 `files`、`img`、`regex`、`over`、`window` 优先级排序
- 面板内支持输入过滤、上下键选择、回车打开、`Esc` 或失焦关闭；输入关键词时也可搜索其他插件指令
- 进入插件时传入匹配后的 payload（文件数组、图片 Data URL、文本、窗口信息），`onPluginEnter` 的 `from` 为 `"panel"`

### 快捷指令全局快捷键

- 在设置窗口「快捷指令」页为任意插件指令绑定全局快捷键，触发时直接进入对应插件，`onPluginEnter` 的 `from` 为 `"hotkey"`
- `over` / `regex` / `files` / `img` / `window` 指令触发时自动捕获选中文本、剪贴板或当前窗口并作为 payload 传入
- 支持与启动器快捷键、超级面板快捷键及其他快捷指令的冲突检测，并在系统注册失败时显示原因
- 绑定关系持久化保存，应用重启后自动重新注册

## 已知缺口

- `db` 尚未实现云端复制同步与完整 PouchDB 冲突处理
- 子窗口支持常用 BrowserWindow 方法，但尚未覆盖完整 Electron BrowserWindow / WebContents / IPC 能力
- preload 运行在独立 Node/Bun 进程，无法直接使用 DOM
- preload 进程依赖本机可用的 Bun 或 Node，未安装时会退化为不可用
- 超级面板尚未实现 ZTools 的中键长按触发，目前通过全局快捷键与托盘菜单呼出
- 快捷指令目前支持插件指令，尚未实现 ZTools 的自动复制/预截图优化、双击修饰键触发与直接绑定本地应用
- `zbrowser`、`runFFmpeg`、AI 模型调用、`startDrag` 与桌面录屏源尚未覆盖

## 扫描真实插件兼容率

```sh
node scripts/scan-ztools-compat.mjs /path/to/ztools/plugins
```

脚本会静态扫描 `utools.*` / `ztools.*` / `window.preload.*` 调用，支持解包目录和 `.asar` 插件包，并自动忽略 preload 自己挂到 `ztools` 上的方法。输出每个插件的 API 覆盖率和缺失 API 列表，支持 `--json` 输出。
