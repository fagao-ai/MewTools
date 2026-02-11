# 插件架构改进：关注点分离

## 问题

**原始设计的问题：**
```rust
// ❌ 后端做了太多事情
impl OssDownloaderPlugin {
    fn save_config() { ... }     // 配置存储
    fn load_config() { ... }     // 配置加载
    fn download_file() { ... }   // OSS 下载（核心功能）
}
```

**问题分析：**
1. 后端插件承担了配置管理职责
2. 每个插件都要自己实现存储逻辑
3. 配置存储方式不统一
4. 增加了后端复杂度和代码量
5. 违反了单一职责原则

## 改进方案

### 新架构：关注点分离

**前端职责：**
- UI 交互
- **配置管理**（使用系统提供的 `context.settings`）
- 组装请求参数

**后端职责：**
- **只负责系统原生能力**（网络请求、文件操作、系统调用）
- 无状态操作
- 纯粹的业务逻辑

```typescript
// ✅ 前端：配置管理
const saveConfig = async () => {
  await props.context.settings.set('oss_config', config.value);
};

const loadConfig = async () => {
  const savedConfig = await props.context.settings.get<OssConfig>('oss_config');
  if (savedConfig) config.value = savedConfig;
};

// ✅ 前端：传递配置给后端
const downloadFile = async () => {
  const response = await props.context.plugins.invoke('oss-downloader', 'download', {
    endpoint: config.value.endpoint,
    bucket: config.value.bucket,
    access_key_id: config.value.accessKeyId,
    access_key_secret: config.value.accessKeySecret,
    object_key: objectKey.value,
    save_path: savePath.value,
  });
};
```

```rust
// ✅ 后端：只负责下载
impl OssDownloaderPlugin {
    fn execute(&self, command: &str, args: Option<Value>) -> Result<Value, String> {
        match command {
            "download" => self.download_file(args),  // 只有一个命令！
            _ => Err("Unknown command"),
        }
    }

    fn download_file(&self, request: &DownloadRequest) -> Result<...> {
        // 1. 构建请求
        // 2. 生成签名
        // 3. 发送 HTTP 请求
        // 4. 保存文件
        // 不需要关心配置从哪来，由前端传入
    }
}
```

## 对比

| 方面 | ❌ 原始设计 | ✅ 改进设计 |
|------|------------|----------|
| **后端命令** | `save_config`, `load_config`, `download` | 只有 `download` |
| **配置存储** | 后端自己处理（使用 `dirs` crate） | 前端使用 `context.settings` |
| **职责** | 后端承担配置管理 + 业务逻辑 | 前端配置，后端业务 |
| **依赖** | 需要 `dirs` crate | 不需要额外依赖 |
| **代码量** | ~350 行 | ~200 行（减少 43%）|
| **可测试性** | 需要 mock 文件系统 | 无状态，易测试 |
| **复用性** | 配置逻辑每个插件都要写 | 所有插件统一使用 `settings` |

## 代码变化

### 前端 (OssDownloader.vue)

**之前：**
```typescript
// 调用后端的 save_config 命令
const response = await props.context.plugins.invoke(
  'oss-downloader',
  'save_config',
  config.value
);
```

**之后：**
```typescript
// 直接使用系统提供的 settings API
await props.context.settings.set('oss_config', config.value);
```

### 后端 (main.rs)

**之前：**
```rust
struct OssDownloaderPlugin {
    config_path: PathBuf,  // 需要管理配置文件
}

impl OssDownloaderPlugin {
    fn save_config(&self, config: &OssConfig) -> Result<()> {
        fs::write(&self.config_path, serde_json::to_string(config)?)?;
        Ok(())
    }

    fn load_config(&self) -> Result<OssConfig> {
        let json = fs::read_to_string(&self.config_path)?;
        Ok(serde_json::from_str(&json)?)
    }

    fn download_file(&self, request: &DownloadRequest) -> Result<...> {
        let config = &request.config;  // 从请求中获取配置
        // ...
    }
}
```

**之后：**
```rust
struct OssDownloaderPlugin;  // 无状态！

impl OssDownloaderPlugin {
    // 不需要 save_config 和 load_config

    fn download_file(&self, request: &DownloadRequest) -> Result<...> {
        // 直接使用请求中的参数
        let url = format!("https://{}.{}/{}",
            request.bucket,
            request.endpoint,
            request.object_key
        );
        // ...
    }
}
```

## 系统级配置管理

MewTools 提供统一的配置管理 API：

```typescript
interface SettingsManager {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  getAll(): Promise<Record<string, any>>;
  reset(): Promise<void>;
}
```

**实现细节：**
```typescript
// src/core/plugin-context.ts
function createSettingsManager(pluginId: string): SettingsManager {
  return {
    async get<T>(key: string): Promise<T | undefined> {
      const storageKey = `plugin_${pluginId}_setting_${key}`;
      const value = localStorage.getItem(storageKey);
      return value ? JSON.parse(value) : undefined;
    },

    async set<T>(key: string, value: T): Promise<void> {
      const storageKey = `plugin_${pluginId}_setting_${key}`;
      localStorage.setItem(storageKey, JSON.stringify(value));
    },
    // ...
  };
}
```

**特点：**
- 每个插件有独立的命名空间
- 自动序列化/反序列化
- 可以迁移到 Tauri 后端存储
- 统一的 API，降低学习成本

## 设计原则

### 1. 单一职责原则 (SRP)
- 前端：UI + 状态管理
- 后端：系统能力封装

### 2. 依赖倒置原则 (DIP)
- 后端不依赖具体的存储实现
- 接收参数，返回结果

### 3. 接口隔离原则 (ISP)
- 后端只提供必要的命令
- 不强迫使用者依赖不需要的接口

### 4. 开闭原则 (OCP)
- 系统提供扩展点 (`context.settings`)
- 插件无需修改系统代码

## 其他改进建议

### 1. 更多系统级服务

可以考虑提供更多系统级服务：

```typescript
interface PluginContext {
  // 已有
  settings: SettingsManager;
  state: StateManager;
  clipboard: ClipboardManager;

  // 可以添加
  storage: StorageManager;      // 文件存储
  network: NetworkManager;       // HTTP 请求封装
  notifications: NotificationManager;  // 通知
  dialog: DialogManager;         // 对话框
}
```

### 2. 后端插件只做"脏活累活"

后端插件应该专注于：
- ✅ 网络请求（需要认证、签名）
- ✅ 文件系统操作（权限控制）
- ✅ 系统调用（进程、剪贴板等）
- ✅ CPU 密集型计算
- ❌ 配置管理（前端做）
- ❌ 状态管理（前端做）
- ❌ UI 逻辑（前端做）

### 3. 插件分类

根据复杂度分类：

**纯前端插件（推荐）**
- 计算器、颜色选择器、UUID 生成器
- 不需要后端，代码简单

**轻量 Hybrid 插件**
- 需要简单的系统能力
- 后端只有 1-2 个命令
- 例如：OSS 下载器

**重量 Hybrid 插件**
- 复杂的系统集成
- 后端有多个命令
- 例如：数据库管理器、API 测试工具

## 总结

**核心思想：让专业的人做专业的事**

- 🎨 **前端**：擅长 UI、状态管理、用户交互 → 负责配置管理
- ⚙️ **后端**：擅长系统调用、性能计算、安全控制 → 负责核心能力
- 🔌 **系统**：提供统一的服务接口（settings, storage, network）

这样的架构：
- ✅ **更清晰**：职责明确，易于理解
- ✅ **更简单**：后端代码量减少 43%
- ✅ **更一致**：所有插件用同样的方式管理配置
- ✅ **更易测试**：后端无状态，前端有统一 mock
- ✅ **更易维护**：关注点分离，修改影响范围小
