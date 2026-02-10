# MewTools 插件开发指南

## 📦 快速开始

### 1. 创建插件目录

在 `plugins/frontend/` 下创建你的插件文件夹：

```bash
cd plugins/frontend
mkdir my-plugin
cd my-plugin
```

### 2. 创建插件配置文件 `plugin.json`

```json
{
  "id": "my-plugin",
  "name": "我的插件",
  "version": "1.0.0",
  "author": "Your Name",
  "description": "插件功能描述",
  "type": "frontend",
  "entry": {
    "frontend": "index.ts"
  },
  "activation": {
    "keywords": ["keyword1", "keyword2"],
    "autoload": true
  }
}
```

**配置说明**：
- `id`: 插件唯一标识（只能包含小写字母、数字、连字符）
- `name`: 显示在启动器中的插件名称
- `keywords`: 搜索关键词（用户输入这些词可以找到你的插件）
- `autoload`: 是否自动加载（建议设为 `true`）

### 3. 创建入口文件 `index.ts`

```typescript
import MyComponent from './MyComponent.vue';
import type { PluginAPI, PluginContext } from '../../../src/types/plugin';

export default function createPlugin(context: PluginContext): PluginAPI {
  return {
    manifest: context as any,
    component: MyComponent,

    async onLoad() {
      console.log('[我的插件] 插件已加载');
    },

    async onActivate(query: string) {
      console.log('[我的插件] 插件已激活，搜索词:', query);
    },

    async onDeactivate() {
      console.log('[我的插件] 插件已关闭');
    },
  };
}
```

### 4. 创建 Vue 组件 `MyComponent.vue`

```vue
<template>
  <div class="my-plugin">
    <h2>{{ title }}</h2>
    <div class="content">
      <input
        v-model="input"
        type="text"
        placeholder="输入内容..."
        class="input"
      />
      <button @click="process" class="btn">处理</button>
    </div>
    <div v-if="result" class="result">
      {{ result }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';

interface Props {
  pluginId: string;
  query?: string;
}

const props = defineProps<Props>();

const title = ref('我的插件');
const input = ref('');
const result = ref('');

function process() {
  // 你的处理逻辑
  result.value = `处理结果: ${input.value}`;
}
</script>

<style scoped>
.my-plugin {
  padding: 20px;
}

.content {
  display: flex;
  gap: 10px;
  margin: 20px 0;
}

.input {
  flex: 1;
  padding: 8px 12px;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  font-size: 14px;
}

.btn {
  padding: 8px 20px;
  background: #3b82f6;
  color: white;
  border: none;
  border-radius: 6px;
  cursor: pointer;
}

.btn:hover {
  background: #2563eb;
}

.result {
  padding: 12px;
  background: #f0f9ff;
  border-radius: 6px;
  margin-top: 10px;
}
</style>
```

### 5. 重启应用

```bash
pnpm tauri dev
```

你的插件现在应该出现在启动器中了！

---

## 🎯 完整示例：倒计时插件

让我们创建一个实用的倒计时插件作为完整示例。

### 目录结构
```
plugins/frontend/countdown-timer/
├── plugin.json
├── index.ts
└── CountdownTimer.vue
```

### `plugin.json`
```json
{
  "id": "countdown-timer",
  "name": "倒计时",
  "version": "1.0.0",
  "author": "MewTools",
  "description": "简单的倒计时工具",
  "type": "frontend",
  "entry": {
    "frontend": "index.ts"
  },
  "activation": {
    "keywords": ["timer", "countdown", "倒计时", "计时器"],
    "autoload": true
  }
}
```

### `index.ts`
```typescript
import CountdownTimer from './CountdownTimer.vue';
import type { PluginAPI, PluginContext } from '../../../src/types/plugin';

export default function createPlugin(context: PluginContext): PluginAPI {
  return {
    manifest: context as any,
    component: CountdownTimer,

    async onLoad() {
      console.log('[倒计时] 插件已加载');
    },

    async onActivate(query: string) {
      console.log('[倒计时] 插件已激活');
    },
  };
}
```

### `CountdownTimer.vue`
```vue
<template>
  <div class="countdown-timer">
    <h2>⏱️ 倒计时</h2>

    <div v-if="!isRunning" class="input-section">
      <div class="time-inputs">
        <div class="time-input">
          <label>分钟</label>
          <input
            v-model.number="minutes"
            type="number"
            min="0"
            max="99"
            class="input"
          />
        </div>
        <div class="time-input">
          <label>秒</label>
          <input
            v-model.number="seconds"
            type="number"
            min="0"
            max="59"
            class="input"
          />
        </div>
      </div>
      <button @click="start" class="btn btn-start">开始</button>
    </div>

    <div v-else class="timer-display">
      <div class="time">{{ displayTime }}</div>
      <div class="controls">
        <button @click="pause" v-if="!isPaused" class="btn btn-pause">暂停</button>
        <button @click="resume" v-else class="btn btn-resume">继续</button>
        <button @click="reset" class="btn btn-reset">重置</button>
      </div>
    </div>

    <div v-if="finished" class="notification">
      ⏰ 时间到！
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onUnmounted } from 'vue';

interface Props {
  pluginId: string;
  query?: string;
}

const props = defineProps<Props>();

const minutes = ref(5);
const seconds = ref(0);
const remainingTime = ref(0);
const isRunning = ref(false);
const isPaused = ref(false);
const finished = ref(false);

let intervalId: number | null = null;

const displayTime = computed(() => {
  const mins = Math.floor(remainingTime.value / 60);
  const secs = remainingTime.value % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
});

function start() {
  remainingTime.value = minutes.value * 60 + seconds.value;
  if (remainingTime.value <= 0) return;

  isRunning.value = true;
  isPaused.value = false;
  finished.value = false;

  intervalId = window.setInterval(() => {
    if (!isPaused.value && remainingTime.value > 0) {
      remainingTime.value--;

      if (remainingTime.value === 0) {
        finished.value = true;
        playSound();
        stop();
      }
    }
  }, 1000);
}

function pause() {
  isPaused.value = true;
}

function resume() {
  isPaused.value = false;
}

function reset() {
  stop();
  isRunning.value = false;
  isPaused.value = false;
  finished.value = false;
  remainingTime.value = 0;
}

function stop() {
  if (intervalId !== null) {
    clearInterval(intervalId);
    intervalId = null;
  }
}

function playSound() {
  // 播放提示音（简单的beep声）
  const audioContext = new AudioContext();
  const oscillator = audioContext.createOscillator();
  const gainNode = audioContext.createGain();

  oscillator.connect(gainNode);
  gainNode.connect(audioContext.destination);

  oscillator.frequency.value = 800;
  oscillator.type = 'sine';

  gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);

  oscillator.start(audioContext.currentTime);
  oscillator.stop(audioContext.currentTime + 0.5);
}

onUnmounted(() => {
  stop();
});
</script>

<style scoped>
.countdown-timer {
  padding: 20px;
  text-align: center;
}

h2 {
  margin: 0 0 20px 0;
  font-size: 24px;
}

.input-section {
  display: flex;
  flex-direction: column;
  gap: 20px;
  align-items: center;
}

.time-inputs {
  display: flex;
  gap: 20px;
}

.time-input {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.time-input label {
  font-size: 12px;
  font-weight: 600;
  color: #666;
}

.input {
  width: 80px;
  padding: 10px;
  border: 2px solid #e0e0e0;
  border-radius: 8px;
  font-size: 18px;
  text-align: center;
}

.input:focus {
  outline: none;
  border-color: #3b82f6;
}

.btn {
  padding: 12px 30px;
  border: none;
  border-radius: 8px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-start {
  background: #10b981;
  color: white;
}

.btn-start:hover {
  background: #059669;
}

.timer-display {
  display: flex;
  flex-direction: column;
  gap: 20px;
  align-items: center;
}

.time {
  font-size: 64px;
  font-weight: 700;
  font-family: monospace;
  color: #3b82f6;
}

.controls {
  display: flex;
  gap: 10px;
}

.btn-pause,
.btn-resume {
  background: #f59e0b;
  color: white;
}

.btn-pause:hover,
.btn-resume:hover {
  background: #d97706;
}

.btn-reset {
  background: #ef4444;
  color: white;
}

.btn-reset:hover {
  background: #dc2626;
}

.notification {
  margin-top: 20px;
  padding: 16px;
  background: #fef3c7;
  border: 2px solid #f59e0b;
  border-radius: 8px;
  font-size: 18px;
  font-weight: 600;
  color: #92400e;
  animation: pulse 1s infinite;
}

@keyframes pulse {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.7;
  }
}
</style>
```

---

## 🔧 实用工具函数

### 剪贴板操作

```typescript
// 复制到剪贴板
async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    console.log('复制成功');
  } catch (err) {
    console.error('复制失败:', err);
  }
}

// 从剪贴板读取
async function readFromClipboard() {
  try {
    const text = await navigator.clipboard.readText();
    return text;
  } catch (err) {
    console.error('读取失败:', err);
    return '';
  }
}
```

### Toast 提示

```vue
<template>
  <div v-if="showToast" class="toast">{{ toastMessage }}</div>
</template>

<script setup lang="ts">
import { ref } from 'vue';

const showToast = ref(false);
const toastMessage = ref('');

function toast(message: string, duration = 2000) {
  toastMessage.value = message;
  showToast.value = true;
  setTimeout(() => {
    showToast.value = false;
  }, duration);
}
</script>

<style scoped>
.toast {
  position: fixed;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  background: #333;
  color: white;
  padding: 12px 24px;
  border-radius: 8px;
  font-size: 14px;
  animation: slideUp 0.3s ease-out;
  z-index: 1000;
}

@keyframes slideUp {
  from {
    opacity: 0;
    transform: translateX(-50%) translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }
}
</style>
```

---

## 📝 插件开发提示

### 1. Props 接口
每个插件组件都会收到这些 props：
```typescript
interface Props {
  pluginId: string;  // 插件ID
  query?: string;    // 启动器搜索词（可选）
}
```

### 2. 样式建议
- 使用 `scoped` 样式避免污染全局
- 推荐使用 flexbox 布局
- 颜色方案：主色 `#3b82f6`，成功 `#10b981`，警告 `#f59e0b`，错误 `#ef4444`
- 圆角：`6px` 或 `8px`
- 间距：`8px`、`12px`、`16px`、`20px`

### 3. 常用插件类型
- **工具类**: 编解码、格式转换、计算器
- **生成器**: UUID、密码、随机数
- **查询类**: 词典、翻译、搜索
- **实用工具**: 倒计时、番茄钟、便签

### 4. 调试技巧
```bash
# 开发模式运行
pnpm tauri dev

# 查看控制台日志
按 Cmd+Option+I (Mac) 或 Ctrl+Shift+I (Windows) 打开开发者工具
```

### 5. 最佳实践
- ✅ 使用 TypeScript 获得类型提示
- ✅ 添加合适的关键词方便搜索
- ✅ 提供清晰的错误提示
- ✅ 支持键盘快捷键
- ✅ 处理边界情况（空输入、无效输入等）
- ✅ 添加加载状态和反馈

---

## 📚 参考现有插件

查看 `plugins/frontend/` 下的内置插件获取更多灵感：
- `example-calculator/` - 基础计算器
- `color-picker/` - 颜色选择器
- `json-formatter/` - JSON 格式化
- `base64-tool/` - Base64 编解码
- `uuid-generator/` - UUID 生成器
- `hash-generator/` - 哈希生成
- `hashids-tool/` - ID 编解码
- `text-tools/` - 文本工具

---

## 🚀 发布你的插件

将来可以考虑：
1. 在插件目录添加 `README.md` 说明文档
2. 添加 `LICENSE` 文件
3. 分享到 GitHub 或插件市场（规划中）

---

有问题？参考 [claude.md](./claude.md) 了解更多架构细节！
