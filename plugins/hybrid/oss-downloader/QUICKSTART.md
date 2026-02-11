# OSS Downloader Plugin - Quick Start

## 文件结构

```
plugins/hybrid/oss-downloader/
├── plugin.json                  # 插件配置文件
├── index.ts                     # 前端入口
├── OssDownloader.vue            # Vue 组件
├── vite.config.plugin.ts        # Vite 构建配置
├── Cargo.toml                   # Rust 项目配置
├── src/
│   └── main.rs                  # Rust 后端实现（独立可执行文件）
├── dist/                        # 前端构建输出
│   ├── index.js
│   ├── index.js.map
│   └── mewtools.css
└── target/release/              # 后端构建输出
    └── oss_downloader           # 可执行文件（通过 stdin/stdout 进行 JSON-RPC 通信）
```

## 架构说明

这是一个 **hybrid 插件**，包含前端和后端两部分：

- **前端**: Vue 3 组件，提供用户界面
- **后端**: Rust 可执行文件，通过 **stdin/stdout + JSON-RPC** 与主应用通信

### 通信机制

后端插件使用 sidecar 进程模式：
1. 主应用通过 **stdin** 发送 JSON-RPC 请求
2. 插件处理请求并通过 **stdout** 返回 JSON-RPC 响应
3. 调试信息输出到 **stderr**

示例 JSON-RPC 请求：
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "execute_command",
  "params": {
    "command": "download",
    "args": {...},
    "context": {"plugin_id": "oss-downloader"}
  }
}
```

示例 JSON-RPC 响应：
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "success": true,
    "file_path": "/path/to/file",
    "file_size": 12345
  }
}
```

## 构建命令

### 前端构建
```bash
cd plugins/hybrid/oss-downloader
npx vite build --config vite.config.plugin.ts
```

### 后端构建
```bash
cargo build --release --manifest-path plugins/hybrid/oss-downloader/Cargo.toml
```

## 使用方法

### 1. 启动插件
在 MewTools 中输入以下关键词之一：
- `oss`
- `download`
- `aliyun`
- `对象存储`

### 2. 配置 OSS 认证信息
首次使用时，需要配置以下信息：

- **Endpoint**: OSS 区域端点，例如 `oss-cn-hangzhou.aliyuncs.com`
  - 杭州: `oss-cn-hangzhou.aliyuncs.com`
  - 北京: `oss-cn-beijing.aliyuncs.com`
  - 上海: `oss-cn-shanghai.aliyuncs.com`
  - 深圳: `oss-cn-shenzhen.aliyuncs.com`

- **Bucket**: 你的存储桶名称

- **Access Key ID**: 阿里云访问密钥 ID

- **Access Key Secret**: 阿里云访问密钥秘密

点击"Save Configuration"保存配置。配置会保存在本地，下次使用时点击"Load Configuration"即可加载。

### 3. 下载文件

1. 在"Object Key"输入框中输入要下载的文件路径
   - 例如: `folder/subfolder/file.pdf`
   - 例如: `images/photo.jpg`

2. 点击"Browse"选择保存位置

3. 点击"Download File"开始下载

文件会以原始文件名保存到选定的文件夹中。

## 功能特性

✅ 支持所有阿里云 OSS 区域
✅ 配置本地保存和加载
✅ 显示文件大小
✅ 简洁直观的界面
✅ 错误提示
✅ 下载进度显示

## 安全说明

- 配置文件以明文形式保存在本地
- 建议使用具有最小权限的 RAM 子账号
- 不要分享配置文件
- 配置文件位置:
  - macOS: `~/Library/Application Support/mewtools/plugins/oss-downloader/config.json`
  - Windows: `%APPDATA%\mewtools\plugins\oss-downloader\config.json`
  - Linux: `~/.config/mewtools/plugins/oss-downloader/config.json`

## 权限要求

此插件需要以下权限：
- **文件系统**: 读写权限（用于下载文件和保存配置）
- **网络**: 访问 OSS 端点

## 常见问题

### 认证失败
- 检查 Access Key ID 和 Secret 是否正确
- 确认 RAM 用户具有 OSS 读取权限
- 确保 Endpoint 与 Bucket 所在区域匹配

### 文件未找到
- 验证 Object Key 是否正确（区分大小写）
- 检查文件是否存在于 Bucket 中
- 确认 Bucket 名称正确

### 下载失败
- 检查网络连接
- 确认目标文件夹存在且可写
- 确保有足够的磁盘空间

## 技术实现

- **前端**: Vue 3 + TypeScript
- **后端**: Rust 独立可执行文件
- **通信协议**: JSON-RPC 2.0 over stdin/stdout
- **HTTP 客户端**: reqwest
- **签名算法**: HMAC-SHA1 (阿里云 OSS 标准)
- **构建工具**: Vite (前端) + Cargo (后端)
