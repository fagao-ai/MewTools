# ZTools / uTools 插件兼容说明

Mewtools 在 WebView 注入 `window.mewtools`，并同时挂载只读别名 `window.utools` 与 `window.ztools`。

## 已实现 API

### 生命周期与输入

- `onPluginEnter` / `onPluginReady` / `onPluginOut` / `onPluginDetach`
- `onThemeChange` / `isDarkColors`
- `setSubInput` / `removeSubInput` / `setSubInputValue`
- `subInputFocus` / `subInputBlur` / `subInputSelect`

### 窗口

- `hideMainWindow` / `showMainWindow`
- `setExpendHeight` / `outPlugin`

### 数据

- 同步 `db.put` / `db.get` / `db.remove` / `db.post` / `db.bulkDocs` / `db.info` / `db.allDocs`
- `db.allDocs(prefix)` 按前缀过滤，`db.allDocs([ids])` 按文档 ID 集合读取
- `db.postAttachment(id, attachment, type)` / `db.getAttachment(id)` / `db.getAttachmentType(id)`
- PouchDB 风格扩展：`db.putAttachment(docId, attachmentId, attachment, type)` / `db.removeAttachment(docId, attachmentId)`
- 附件支持 `Uint8Array`、`ArrayBuffer`、`Buffer`、base64 字符串；异步 `db.promises.postAttachment` 额外支持 `Blob`
- 异步 `db.promises.*` 覆盖全部文档与附件 API
- 同步 `dbStorage.setItem` / `dbStorage.getItem` / `dbStorage.removeItem`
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

- `showOpenDialog` / `showSaveDialog`
- `selectFile` / `selectFiles` / `selectDirectory` / `selectFolder` / `pickFiles`
- `shellOpenExternal` / `shellOpenPath` / `shellOpenWithDefaultApp`
- `shellShowItemInFolder` / `shellTrashItem` / `shellBeep`
- `getAppName` / `getAppVersion` / `getAppId` / `getAppPath` / `getPath`
- `isDev` / `isMacOS` / `isWindows` / `isLinux`
- `getSystemInfo` / `getCurrentFolderPath` / `readCurrentFolderPath`
- `getFileIcon`
- `showNotification` / `notify`

### 屏幕

- `screenCapture`（返回 `{ isOk, url }`，支持 callback）
- `screenColorPick`（返回 `{ hex, rgb, r, g, b }`，支持 callback）
- `getCursorScreenPoint`
- `getPrimaryDisplay` / `getAllDisplays` / `getDisplayNearestPoint`

### Preload Sidecar

- `window.preload.<method>(...args)` 通过 JSON-RPC 转发到 Bun/Node Sidecar
- 按插件隔离进程，支持死亡重启、超时与非阻塞轮询

### 特性与匹配指令

- 文本指令：`cmds` 中的字符串或 `{ type: "text", label }`，payload 为命令后的剩余输入
- `regex`：支持 `/pattern/flags` 与 `minLength`，payload 为完整匹配文本
- `files`：自动读取剪贴板文件，支持 `fileType`、`extensions`、`match`、`minLength`、`maxLength`
- `img`：自动读取剪贴板图片，payload 为 Base64 Data URL
- `over`：使用剪贴板文本或输入文本，支持 `exclude`、`minLength`、`maxLength`
- `onPluginEnter` 回调收到 `{ code, type, payload, from }`

## 已知缺口

- `db` 尚未实现云端复制同步与完整 PouchDB 冲突处理
- preload 运行在独立 Node/Bun 进程，无法直接使用 Electron 模块或 DOM
- `window` 类型指令（当前活动窗口匹配）与超级面板尚未覆盖
- 剪贴板上下文来自系统剪贴板轮询，尚未实现 Super Panel 的划词选中触发

## 扫描真实插件兼容率

```sh
node scripts/scan-ztools-compat.mjs /path/to/ztools/plugins
```

脚本会静态扫描 `utools.*` / `ztools.*` / `window.preload.*` 调用，输出每个插件的 API 覆盖率和缺失 API 列表。支持 `--json` 输出。
