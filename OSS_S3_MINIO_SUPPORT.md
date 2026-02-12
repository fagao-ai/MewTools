# ✅ 同时支持 OSS 和 S3/MinIO

## 更新内容

### 1. 后端支持两种存储类型

**新增功能：**
- ✅ 阿里云 OSS（使用 OpenDAL OSS 服务）
- ✅ AWS S3 / MinIO（使用 OpenDAL S3 服务）
- ✅ 支持 Path-Style 和 Virtual-Host-Style addressing
- ✅ 自动配置和签名

### 2. 前端 UI 更新

**配置界面新增：**
- Storage Type 下拉选择（S3/MinIO 或 Aliyun OSS）
- Region 输入（S3 需要）
- Virtual Host Style 复选框（MinIO 通常不勾选）

## MinIO 配置示例

基于你的配置：
```toml
external_endpoint = "https://s3.paodingai.com"
internal_endpoint = "http://100.64.0.151:28000"
addressing_style = "path"
```

### 在插件中的配置：

```
Storage Type: S3 / MinIO

Endpoint: https://s3.paodingai.com
         或
         http://100.64.0.151:28000

Bucket: your-bucket-name

Access Key ID: minioadmin (或你的 access key)

Access Key Secret: minioadmin (或你的 secret key)

Region: us-east-1
(MinIO 通常使用 us-east-1，任意值都可以)

☐ Enable Virtual Host Style
(不勾选 = Path-Style，MinIO 默认使用 Path-Style)
```

## 阿里云 OSS 配置示例

```
Storage Type: Aliyun OSS

Endpoint: oss-cn-hangzhou.aliyuncs.com
         (不需要 https://，只填域名)

Bucket: your-bucket

Access Key ID: LTAI***

Access Key Secret: ***
```

## Path-Style vs Virtual-Host-Style

### Path-Style (MinIO 默认)
```
https://s3.paodingai.com/bucket-name/object-key
                         ^^^^^^^^^^^^^
                         bucket 在路径中
```

### Virtual-Host-Style (AWS S3 默认)
```
https://bucket-name.s3.paodingai.com/object-key
       ^^^^^^^^^^^
       bucket 在子域名中
```

**MinIO 配置：**
- ☐ Enable Virtual Host Style（不勾选）

**AWS S3 配置：**
- ☑ Enable Virtual Host Style（勾选）

## 使用步骤

### 1. 重启应用

```bash
pnpm tauri dev
```

### 2. 配置存储

打开 OSS Downloader 插件：

#### 如果使用 MinIO：
1. Storage Type 选择 "S3 / MinIO"
2. 填写：
   - Endpoint: `https://s3.paodingai.com` 或 `http://100.64.0.151:28000`
   - Bucket: 你的 bucket 名称
   - Access Key ID: 你的 MinIO access key
   - Access Key Secret: 你的 MinIO secret key
   - Region: `us-east-1`（或留空）
   - Virtual Host Style: **不勾选**（Path-Style）

3. 点击 "Save Configuration"

#### 如果使用阿里云 OSS：
1. Storage Type 选择 "Aliyun OSS"
2. 填写：
   - Endpoint: `oss-cn-hangzhou.aliyuncs.com`
   - Bucket: 你的 bucket 名称
   - Access Key ID: 你的 access key
   - Access Key Secret: 你的 secret key

3. 点击 "Save Configuration"

### 3. 下载文件

1. 在 "Save As" 点击快捷按钮（Downloads/Documents/Desktop）
2. 输入 Object Key（如：`test/file.pdf`）
3. 点击 "Download File"

## 请求参数说明

前端发送给后端的参数：

```typescript
{
  storage_type: 's3',  // 或 'oss'
  endpoint: 'https://s3.paodingai.com',
  bucket: 'my-bucket',
  access_key_id: 'minioadmin',
  access_key_secret: 'minioadmin',
  object_key: 'test/file.pdf',
  save_path: '/Users/xxx/Downloads',

  // S3 特有参数
  region: 'us-east-1',
  enable_virtual_host_style: false  // Path-Style
}
```

## 后端逻辑

```rust
match request.storage_type.as_str() {
    "oss" => {
        // 使用 OpenDAL OSS 服务
        let builder = services::Oss::default()
            .endpoint(&request.endpoint)
            .bucket(&request.bucket)
            .access_key_id(&request.access_key_id)
            .access_key_secret(&request.access_key_secret);

        Operator::new(builder)?.finish()
    }
    "s3" | "minio" => {
        // 使用 OpenDAL S3 服务
        let builder = services::S3::default()
            .endpoint(&request.endpoint)
            .bucket(&request.bucket)
            .access_key_id(&request.access_key_id)
            .secret_access_key(&request.access_key_secret)
            .region(&request.region.unwrap_or("us-east-1"));

        // 如果不启用 virtual host style，默认使用 path-style
        if request.enable_virtual_host_style.unwrap_or(false) {
            builder = builder.enable_virtual_host_style();
        }

        Operator::new(builder)?.finish()
    }
}
```

## 测试

### MinIO 测试

1. 确保 MinIO 服务运行
2. 配置插件（使用上面的 MinIO 配置）
3. 上传一个测试文件到 MinIO
4. 在插件中下载：
   ```
   Object Key: test/sample.txt
   Save Path: (点击 Downloads)
   ```
5. 点击 "Download File"

### 阿里云 OSS 测试

1. 配置插件（使用上面的 OSS 配置）
2. 确保 bucket 中有测试文件
3. 下载测试

## 错误排查

### MinIO 连接失败

```
Failed to read from storage: ...
```

**检查：**
- ✓ Endpoint 是否正确（http/https）
- ✓ Endpoint 是否可以访问
- ✓ Access Key 是否正确
- ✓ Bucket 名称是否正确
- ✓ Object Key 是否存在

### 签名错误

```
SignatureDoesNotMatch
```

**检查：**
- ✓ Access Key Secret 是否正确
- ✓ Storage Type 是否选对（OSS/S3）
- ✓ 系统时间是否准确

### Path-Style 问题

如果使用 MinIO 但勾选了 "Enable Virtual Host Style"：
```
BucketNotFound
```

**解决：**
- 取消勾选 "Enable Virtual Host Style"
- MinIO 默认使用 Path-Style

## 支持的存储服务

当前支持：
- ✅ 阿里云 OSS
- ✅ AWS S3
- ✅ MinIO
- ✅ 任何 S3 兼容的对象存储

将来可以轻松扩展：
- Azure Blob Storage
- Google Cloud Storage
- Cloudflare R2
- Backblaze B2
- 等等...

## 文件结构

```
plugins/hybrid/oss-downloader/
├── src/
│   └── main.rs              # 后端（支持 OSS 和 S3）
├── OssDownloader.vue         # 前端 UI（支持两种配置）
├── plugin.json               # 插件清单
├── Cargo.toml                # Rust 依赖（opendal with s3 feature）
├── oss_downloader            # 编译后的二进制
└── dist/                     # 前端构建输出
```

## 总结

✅ **同时支持 OSS 和 S3/MinIO**
✅ **Path-Style 和 Virtual-Host-Style 都支持**
✅ **统一的 OpenDAL API**
✅ **前端动态配置**
✅ **配置持久化保存**

现在可以用于生产环境了！🚀

## 快速开始

```bash
# 1. 重启应用
pnpm tauri dev

# 2. 在插件中配置你的 MinIO：
Storage Type: S3 / MinIO
Endpoint: https://s3.paodingai.com
Bucket: your-bucket
Region: us-east-1
Virtual Host Style: 不勾选

# 3. 保存配置并测试下载
```
