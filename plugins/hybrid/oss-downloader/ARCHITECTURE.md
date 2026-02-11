# OSS Downloader 插件架构说明

## 插件类型：Hybrid (前端 + 后端)

这个插件展示了 MewTools 的 **hybrid 插件架构**，结合了前端 UI 和后端系统能力。

## 架构图

```
┌─────────────────────────────────────────────┐
│         MewTools Main App (Tauri)          │
│                                             │
│  ┌──────────────┐      ┌────────────────┐  │
│  │   Frontend   │      │ SidecarManager │  │
│  │  (Vue App)   │      │   (Rust IPC)   │  │
│  └──────┬───────┘      └────────┬───────┘  │
│         │                       │          │
└─────────┼───────────────────────┼──────────┘
          │                       │
          │ Load Component        │ JSON-RPC via
          │                       │ stdin/stdout
          ▼                       ▼
┌─────────────────┐     ┌─────────────────────┐
│  Frontend       │     │  Backend Binary     │
│  (Vue Component)│     │  (Rust Executable)  │
│                 │     │                     │
│ OssDownloader   │     │ oss_downloader      │
│  .vue           │     │                     │
│                 │     │ • Load config       │
│ • UI controls   │────>│ • Save config       │
│ • User input    │ IPC │ • Download file     │
│ • Display result│<────│ • OSS auth/request  │
└─────────────────┘     └─────────────────────┘
```

## 为什么使用 stdin/stdout + JSON-RPC？

### 1. 进程隔离
- 后端插件运行在独立进程中，崩溃不影响主应用
- 更好的安全性和稳定性

### 2. 语言无关
- 可以用任何语言实现插件（只要支持 stdin/stdout）
- 不需要 FFI (Foreign Function Interface)
- 不需要担心 ABI 兼容性

### 3. 简单的生命周期管理
```rust
// 在 sidecar_manager.rs 中
pub enum ProcessMode {
    Ephemeral,  // 闲置后自动退出
    Daemon,     // 持续运行
}
```

### 4. 标准化通信协议
JSON-RPC 2.0 是一个标准协议，具有：
- 请求/响应匹配（通过 ID）
- 错误处理规范
- 工具和调试支持

## 对比：动态库 vs Sidecar 进程

### 动态库方式 (lib.rs + cdylib)
```rust
// 需要定义 C FFI
#[repr(C)]
pub struct PluginVTable {
    pub init: unsafe extern "C" fn() -> *mut c_void,
    pub execute: unsafe extern "C" fn(...) -> *mut c_char,
    // ...
}
```

**优点**:
- 更快的调用（无进程间通信开销）
- 直接内存访问

**缺点**:
- 必须使用 Rust 或 C/C++
- 需要处理复杂的 FFI 和内存安全
- 插件崩溃会影响主应用
- 平台相关（.dylib, .so, .dll）

### Sidecar 进程方式 (main.rs + JSON-RPC)
```rust
// 简单的 stdin/stdout 循环
fn main() {
    for line in stdin.lock().lines() {
        let request: JsonRpcRequest = serde_json::from_str(&line)?;
        let response = handle_request(request);
        println!("{}", serde_json::to_string(&response)?);
    }
}
```

**优点**:
- 进程隔离，更安全
- 语言无关（Python, Node.js, Go 等都可以）
- 简单的通信协议
- 易于调试和测试
- 不需要处理 FFI 复杂性

**缺点**:
- 略高的延迟（进程间通信）
- 需要管理进程生命周期

## JSON-RPC 通信示例

### 请求格式
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "execute_command",
  "params": {
    "command": "download",
    "args": {
      "config": {
        "endpoint": "oss-cn-hangzhou.aliyuncs.com",
        "bucket": "my-bucket",
        "accessKeyId": "...",
        "accessKeySecret": "..."
      },
      "object_key": "folder/file.pdf",
      "save_path": "/Users/xxx/Downloads"
    },
    "context": {
      "plugin_id": "oss-downloader"
    }
  }
}
```

### 成功响应
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "success": true,
    "file_path": "/Users/xxx/Downloads/file.pdf",
    "file_size": 123456
  }
}
```

### 错误响应
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "error": {
    "code": -32603,
    "message": "Request failed with status 403: AccessDenied"
  }
}
```

## 手动测试

你可以直接测试后端插件：

```bash
# 测试 load_config 命令
echo '{"jsonrpc":"2.0","id":1,"method":"execute_command","params":{"command":"load_config","args":{},"context":{"plugin_id":"oss-downloader"}}}' | \
  ./plugins/hybrid/oss-downloader/oss_downloader

# 测试 save_config 命令
echo '{"jsonrpc":"2.0","id":2,"method":"execute_command","params":{"command":"save_config","args":{"endpoint":"oss-cn-hangzhou.aliyuncs.com","bucket":"test","accessKeyId":"key","accessKeySecret":"secret"},"context":{"plugin_id":"oss-downloader"}}}' | \
  ./plugins/hybrid/oss-downloader/oss_downloader
```

## 文件结构

```
plugins/hybrid/oss-downloader/
├── plugin.json              # 插件元数据
│   └── entry.backend: "oss_downloader"  # 二进制文件名
│
├── oss_downloader           # 可执行文件 ← SidecarManager 启动这个
│
├── dist/                    # 前端构建输出
│   ├── index.js            # Vue 组件编译后的代码
│   └── mewtools.css
│
├── src/
│   └── main.rs             # 后端源码（stdin/stdout 循环）
│
└── Cargo.toml              # [[bin]] 而不是 [lib]
```

## 调试技巧

### 1. 查看 stderr 输出
```rust
writeln!(&mut stderr, "[OssDownloader] Debug info: {}", value).ok();
```

### 2. 测试 JSON-RPC 通信
```bash
# 发送请求并查看响应
echo '...' | ./oss_downloader 2>&1
```

### 3. 检查进程是否运行
```bash
ps aux | grep oss_downloader
```

## 总结

MewTools 的 hybrid 插件架构使用 **sidecar 进程 + JSON-RPC**：

✅ **进程隔离** - 插件崩溃不影响主应用
✅ **语言无关** - 可以用任何语言编写插件
✅ **简单调试** - 标准的 stdin/stdout，易于测试
✅ **标准协议** - JSON-RPC 2.0 是成熟的工业标准
✅ **易于维护** - 不需要处理复杂的 FFI 或内存管理

这种架构在 **安全性、灵活性和易用性** 之间取得了很好的平衡！
