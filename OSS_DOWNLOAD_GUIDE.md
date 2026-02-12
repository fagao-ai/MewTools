# OSS 下载功能测试指南

## 当前实现

### 技术栈
- **HTTP 客户端**: reqwest (blocking)
- **签名算法**: HMAC-SHA1 (阿里云 OSS 标准)
- **授权方式**: Authorization: OSS AccessKeyId:Signature

### 签名流程

```rust
// 1. 构建签名字符串
StringToSign = HTTP-Verb + "\n"
             + Content-MD5 + "\n"
             + Content-Type + "\n"
             + Date + "\n"
             + CanonicalizedResource

// 2. 计算 HMAC-SHA1
Signature = Base64(HMAC-SHA1(AccessKeySecret, StringToSign))

// 3. 构建 Authorization
Authorization = "OSS " + AccessKeyId + ":" + Signature
```

## 测试步骤

### 1. 准备测试环境

确保有：
- ✅ 阿里云 OSS Bucket
- ✅ Access Key ID
- ✅ Access Key Secret
- ✅ Endpoint (如: oss-cn-hangzhou.aliyuncs.com)
- ✅ 测试文件已上传到 OSS

### 2. 配置 OSS 插件

```
Endpoint: oss-cn-hangzhou.aliyuncs.com
Bucket: your-bucket-name
Access Key ID: LTAI***
Access Key Secret: ***
```

点击 "Save Configuration"

### 3. 测试下载

```
Object Key: test/sample.pdf
Save Path: (点击 Downloads 按钮)
```

点击 "Download File"

### 4. 检查结果

**成功情况：**
```
✓ File downloaded successfully!
Saved to: /Users/xxx/Downloads/sample.pdf
Size: 1.23 MB
```

**失败情况可能的原因：**

#### 错误 1: 403 Forbidden
```
Request failed with status 403
```
**原因**:
- Access Key 错误
- 签名算法错误
- 文件访问权限问题

**解决**:
- 检查 Access Key ID 和 Secret 是否正确
- 确认 Bucket 权限设置
- 确认文件存在且可访问

#### 错误 2: 404 Not Found
```
Request failed with status 404
```
**原因**:
- Object Key 不存在
- Bucket 名称错误
- Endpoint 区域不匹配

**解决**:
- 在 OSS 控制台确认文件存在
- 检查 Object Key 路径是否正确（包含目录路径）
- 确认 Endpoint 区域

#### 错误 3: SignatureDoesNotMatch
```
The request signature we calculated does not match the signature you provided
```
**原因**:
- 签名算法实现有误
- 时间不同步

**解决**:
- 检查系统时间是否准确
- 可能需要使用 AWS SDK 替代当前实现

## 当前实现 vs AWS SDK

### 当前实现（手动签名）

**优点：**
- ✅ 轻量级，依赖少
- ✅ 完全控制签名过程
- ✅ 易于调试

**缺点：**
- ❌ 只实现了基本的 GET 请求
- ❌ 不支持高级功能（断点续传、分片上传等）
- ❌ 签名实现需要自己维护

### AWS SDK for Rust（推荐升级）

**优点：**
- ✅ 官方支持，稳定可靠
- ✅ 完整的 S3 功能
- ✅ 自动处理签名、重试、错误
- ✅ 支持异步操作
- ✅ 更好的性能

**缺点：**
- ❌ 依赖较多
- ❌ 二进制体积较大

## 如果当前实现有问题，升级到 AWS SDK

### 修改 Cargo.toml

```toml
[dependencies]
aws-config = "1.1"
aws-sdk-s3 = "1.15"
tokio = { version = "1", features = ["full"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
```

### 修改 main.rs

```rust
use aws_sdk_s3::Client;
use aws_sdk_s3::config::{Credentials, Region};
use aws_config::BehaviorVersion;

async fn download_file(request: &DownloadRequest) -> Result<(String, u64), String> {
    // 配置自定义 endpoint
    let creds = Credentials::new(
        &request.access_key_id,
        &request.access_key_secret,
        None,
        None,
        "custom"
    );

    let region = Region::new("cn-hangzhou");

    let config = aws_config::defaults(BehaviorVersion::latest())
        .credentials_provider(creds)
        .region(region)
        .endpoint_url(format!("https://{}", request.endpoint))
        .load()
        .await;

    let client = Client::new(&config);

    // 下载文件
    let resp = client
        .get_object()
        .bucket(&request.bucket)
        .key(&request.object_key)
        .send()
        .await
        .map_err(|e| format!("Failed to download: {}", e))?;

    // 读取内容
    let data = resp.body.collect().await
        .map_err(|e| format!("Failed to read body: {}", e))?;

    let bytes = data.into_bytes();

    // 保存文件
    let file_name = request.object_key.split('/').last().unwrap_or("file");
    let save_path = PathBuf::from(&request.save_path).join(file_name);

    tokio::fs::write(&save_path, &bytes).await
        .map_err(|e| format!("Failed to write file: {}", e))?;

    Ok((save_path.to_string_lossy().to_string(), bytes.len() as u64))
}
```

## 我的建议

1. **先测试当前实现**
   - 配置正确的 OSS 信息
   - 尝试下载一个小文件
   - 查看是否成功

2. **如果当前实现能工作**
   - 保持简单就好
   - 只在需要高级功能时才升级

3. **如果遇到签名问题**
   - 升级到 AWS SDK
   - 更稳定可靠

## 测试命令

```bash
# 重新构建插件
cd plugins/hybrid/oss-downloader
cargo build --release

# 重启应用
cd ../../../
pnpm tauri dev
```

然后在 OSS 插件中测试下载功能。

## 需要我升级到 AWS SDK 吗？

如果当前实现有问题，告诉我，我立即升级到专业的 AWS SDK！
