# Hashids Tool Plugin (Sqids)

## 🔢 功能说明

Hashids Tool 使用 **Sqids** 库（Hashids 的继任者）来编码和解码数字 ID。它可以将数字 ID（如数据库主键）转换为短小的、URL 友好的字符串。

**默认配置**（与 Python 版本一致）：
```javascript
alphabet = "hOar8NqDuQwx7Kk3lcv9UefV1zC5nsgAWRJGbYZLmdoX6yEIHMiTtPSpF40Bj2"
minLength = 6
```

**示例**：
- `1` → `4E9nFu`
- `123` → `3Zy5wW`
- `456` → `8Qx2rT`

## ⚙️ 主要功能

### 1. Encode（编码）
将数字 ID 转换为 hashed 字符串

**输入示例**：
```
1
123
456
```

或逗号分隔：
```
1, 123, 456
```

**输出示例**（使用默认配置）：
```
4E9nFu
3Zy5wW
8Qx2rT
```

### 2. Decode（解码）
将 hashed 字符串转换回数字 ID

**输入示例**：
```
4E9nFu
3Zy5wW
```

**输出示例**：
```
1
123
```

## 🔐 配置选项

### Salt / Secret Key（密钥）
- 用于打乱字母表的种子
- **相同的 salt 才能正确解码**
- 示例：`my-app-secret-2024`
- 建议为每个应用使用唯一的 salt

### Minimum Length（最小长度）
- 生成的 hash 的最小长度
- 较短的 ID 会被填充到这个长度
- 默认：0（不填充）
- 示例：设为 6 会生成至少 6 个字符的 hash

## 💡 使用场景

### 场景 1: URL 缩短
```
原始 URL: https://example.com/post/1
编码后:   https://example.com/post/4E9nFu

好处：更短、更美观、隐藏真实 ID
```

### 场景 2: 隐藏数据库 ID
```
用户 ID:  1, 2, 3...
编码后:   4E9nFu, xOqZ5w, 7Px3mY...

好处：防止用户猜测系统有多少用户
```

## 🎯 使用示例

### 示例 1: 基础使用（默认配置）
1. 输入 ID: `1`
2. 点击 Encode
3. 得到 hash: `4E9nFu`
4. 复制到剪贴板

### 示例 2: 使用自定义 alphabet
1. 设置 Custom Alphabet: `abcdefghijklmnopqrstuvwxyz0123456789`
2. 输入 ID: `1`
3. 得到 hash: 与默认不同的结果
4. 解码时必须使用相同的 alphabet

### 示例 3: 批量编码
1. 输入多个 ID (一行一个或逗号分隔):
   ```
   1
   2
   3
   ```
2. 得到多个 hash:
   ```
   4E9nFu
   xOqZ5w
   7Px3mY
   ```

### 示例 4: 设置最小长度
1. 设置 Minimum Length: `8`
2. 输入 ID: `1`
3. 得到 hash: `4E9nFu00` (填充到 8 位)

## ⚠️ 注意事项

1. **Alphabet 很重要**：
   - 使用相同 alphabet 才能解码
   - 不要随意更改 alphabet
   - 建议保存在配置文件中

2. **不是加密**：
   - Sqids 不是加密算法
   - 使用相同的 alphabet，任何人都能解码
   - 不要用于敏感数据保护

3. **只支持非负整数**：
   - 输入必须是 0 或正整数
   - 不支持负数或小数

4. **区分大小写**：
   - `4E9nFu` 和 `4e9nfu` 是不同的 hash
   - 解码时要保持大小写一致

## 🔑 关键词触发

在启动器中输入以下任一关键词可快速打开此插件：
- `hashids`
- `hashid`
- `encode`
- `decode`
- `id`

## 💾 实际应用示例

### Python 后端配置（保持一致）
```python
from sqids import Sqids

# 必须与前端配置完全一致
alphabet = "hOar8NqDuQwx7Kk3lcv9UefV1zC5nsgAWRJGbYZLmdoX6yEIHMiTtPSpF40Bj2"
HASHID_MIN_LENGTH = 6

sqids = Sqids(alphabet=alphabet, min_length=HASHID_MIN_LENGTH)

# 编码
user_id = 1
hash_id = sqids.encode([user_id])  # "4E9nFu"
url = f"https://myapp.com/user/{hash_id}"

# 解码
decoded = sqids.decode("4E9nFu")  # [1]
```

### JavaScript/Node.js 前端配置
```javascript
import Sqids from 'sqids';

const sqids = new Sqids({
  alphabet: 'hOar8NqDuQwx7Kk3lcv9UefV1zC5nsgAWRJGbYZLmdoX6yEIHMiTtPSpF40Bj2',
  minLength: 6
});

// 编码
const userId = 1;
const hashId = sqids.encode([userId]); // "4E9nFu"

// 解码
const decoded = sqids.decode('4E9nFu'); // [1]
```

## 🚀 最佳实践

1. **统一使用 alphabet**：在整个应用（前端+后端）中使用相同的 alphabet
2. **记录配置**：将 alphabet 和 minLength 保存在环境变量或配置文件中
3. **设置最小长度**：建议至少 6 位，防止过短
4. **前后端一致**：确保前后端使用相同的 Sqids 配置

## 🔗 相关链接

- [Sqids 官网](https://sqids.org/)
- [Sqids JavaScript](https://github.com/sqids/sqids-javascript)
- [Sqids Python](https://github.com/sqids/sqids-python)

---

**提示**：此插件使用官方 Sqids 库，与 Python 版本完全兼容。只要使用相同的 alphabet 和 minLength，前后端编解码结果完全一致！
