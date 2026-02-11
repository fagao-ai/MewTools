<template>
  <div class="oss-downloader">
    <div class="header">
      <h2>OSS Downloader</h2>
      <p>Download files from Aliyun Object Storage Service</p>
    </div>

    <div class="content">
      <!-- Configuration Section -->
      <div class="config-section">
        <h3>OSS Configuration</h3>
        <div class="config-form">
          <div class="form-group">
            <label>Endpoint:</label>
            <input
              v-model="config.endpoint"
              type="text"
              placeholder="e.g., oss-cn-hangzhou.aliyuncs.com"
              class="input"
            />
          </div>
          <div class="form-group">
            <label>Bucket:</label>
            <input
              v-model="config.bucket"
              type="text"
              placeholder="Your bucket name"
              class="input"
            />
          </div>
          <div class="form-group">
            <label>Access Key ID:</label>
            <input
              v-model="config.accessKeyId"
              type="text"
              placeholder="Your access key ID"
              class="input"
            />
          </div>
          <div class="form-group">
            <label>Access Key Secret:</label>
            <input
              v-model="config.accessKeySecret"
              type="password"
              placeholder="Your access key secret"
              class="input"
            />
          </div>
          <div class="form-actions">
            <button @click="saveConfig" class="btn btn-primary">
              Save Configuration
            </button>
            <button @click="loadConfig" class="btn btn-secondary">
              Load Configuration
            </button>
          </div>
        </div>
      </div>

      <!-- Download Section -->
      <div class="download-section">
        <h3>Download File</h3>
        <div class="download-form">
          <div class="form-group">
            <label>Object Key:</label>
            <input
              v-model="objectKey"
              type="text"
              placeholder="e.g., folder/file.pdf"
              class="input"
              @keyup.enter="downloadFile"
            />
          </div>
          <div class="form-group">
            <label>Save As:</label>
            <div class="file-path-group">
              <input
                v-model="savePath"
                type="text"
                placeholder="Select destination folder"
                class="input"
                readonly
              />
              <button @click="selectSavePath" class="btn btn-secondary">
                Browse
              </button>
            </div>
          </div>
          <button
            @click="downloadFile"
            :disabled="!canDownload || downloading"
            class="btn btn-primary btn-download"
          >
            {{ downloading ? 'Downloading...' : 'Download File' }}
          </button>
        </div>
      </div>

      <!-- Progress Section -->
      <div v-if="downloading" class="progress-section">
        <div class="progress-bar">
          <div class="progress-fill" :style="{ width: progress + '%' }"></div>
        </div>
        <p class="progress-text">{{ progressText }}</p>
      </div>

      <!-- Result Section -->
      <div v-if="result" class="result-section">
        <div :class="['result-message', result.success ? 'success' : 'error']">
          <span class="result-icon">{{ result.success ? '✓' : '✗' }}</span>
          <span>{{ result.message }}</span>
        </div>
        <div v-if="result.success && result.filePath" class="file-info">
          <p><strong>Saved to:</strong> {{ result.filePath }}</p>
          <p v-if="result.fileSize"><strong>Size:</strong> {{ formatFileSize(result.fileSize) }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { open } from '@tauri-apps/plugin-dialog';
import type { PluginContext } from '../../../src/types/plugin';

const props = defineProps<{
  context: PluginContext;
}>();

interface OssConfig {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  accessKeySecret: string;
}

const config = ref<OssConfig>({
  endpoint: '',
  bucket: '',
  accessKeyId: '',
  accessKeySecret: '',
});

const objectKey = ref('');
const savePath = ref('');
const downloading = ref(false);
const progress = ref(0);
const progressText = ref('');
const result = ref<{
  success: boolean;
  message: string;
  filePath?: string;
  fileSize?: number;
} | null>(null);

const canDownload = computed(() => {
  return (
    config.value.endpoint &&
    config.value.bucket &&
    config.value.accessKeyId &&
    config.value.accessKeySecret &&
    objectKey.value &&
    savePath.value
  );
});

// 组件挂载时自动加载配置
onMounted(async () => {
  await loadConfig();
});

const saveConfig = async () => {
  try {
    // 使用系统提供的 settings API 存储配置
    await props.context.settings.set('oss_config', config.value);

    result.value = {
      success: true,
      message: 'Configuration saved successfully',
    };
  } catch (error: any) {
    result.value = {
      success: false,
      message: `Error: ${error.message || error}`,
    };
  }
};

const loadConfig = async () => {
  try {
    // 使用系统提供的 settings API 加载配置
    const savedConfig = await props.context.settings.get<OssConfig>('oss_config');

    if (savedConfig) {
      config.value = savedConfig;
      result.value = {
        success: true,
        message: 'Configuration loaded successfully',
      };
    } else {
      result.value = {
        success: false,
        message: 'No saved configuration found',
      };
    }
  } catch (error: any) {
    result.value = {
      success: false,
      message: `Error: ${error.message || error}`,
    };
  }
};

const selectSavePath = async () => {
  try {
    const selected = await open({
      directory: true,
      multiple: false,
      title: 'Select destination folder',
    });

    if (selected) {
      savePath.value = selected as string;
    }
  } catch (error) {
    console.error('Failed to select path:', error);
  }
};

const downloadFile = async () => {
  if (!canDownload.value) return;

  downloading.value = true;
  progress.value = 0;
  progressText.value = 'Starting download...';
  result.value = null;

  try {
    // 后端只负责下载，配置从前端传递
    const response = await props.context.plugins.invoke('oss-downloader', 'download', {
      endpoint: config.value.endpoint,
      bucket: config.value.bucket,
      access_key_id: config.value.accessKeyId,
      access_key_secret: config.value.accessKeySecret,
      object_key: objectKey.value,
      save_path: savePath.value,
    });

    if (response.success) {
      progress.value = 100;
      result.value = {
        success: true,
        message: 'File downloaded successfully!',
        filePath: response.file_path,
        fileSize: response.file_size,
      };
    } else {
      result.value = {
        success: false,
        message: response.error || 'Failed to download file',
      };
    }
  } catch (error: any) {
    result.value = {
      success: false,
      message: `Error: ${error.message || error}`,
    };
  } finally {
    downloading.value = false;
  }
};

const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
};
</script>

<style scoped>
.oss-downloader {
  padding: 20px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
}

.header {
  margin-bottom: 24px;
  text-align: center;
}

.header h2 {
  margin: 0 0 8px 0;
  font-size: 24px;
  font-weight: 600;
  color: #1a1a1a;
}

.header p {
  margin: 0;
  font-size: 14px;
  color: #666;
}

.content {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.config-section,
.download-section {
  background: #f8f9fa;
  border-radius: 8px;
  padding: 20px;
}

.config-section h3,
.download-section h3 {
  margin: 0 0 16px 0;
  font-size: 16px;
  font-weight: 600;
  color: #333;
}

.config-form,
.download-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-group label {
  font-size: 13px;
  font-weight: 500;
  color: #555;
}

.input {
  padding: 8px 12px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 14px;
  transition: border-color 0.2s;
}

.input:focus {
  outline: none;
  border-color: #3b82f6;
}

.input::placeholder {
  color: #999;
}

.file-path-group {
  display: flex;
  gap: 8px;
}

.file-path-group .input {
  flex: 1;
}

.form-actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.btn {
  padding: 10px 16px;
  border: none;
  border-radius: 4px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-primary {
  background: #3b82f6;
  color: white;
}

.btn-primary:hover:not(:disabled) {
  background: #2563eb;
}

.btn-secondary {
  background: #6b7280;
  color: white;
}

.btn-secondary:hover:not(:disabled) {
  background: #4b5563;
}

.btn-download {
  width: 100%;
  margin-top: 8px;
}

.progress-section {
  padding: 16px;
  background: #f8f9fa;
  border-radius: 8px;
}

.progress-bar {
  width: 100%;
  height: 8px;
  background: #e5e7eb;
  border-radius: 4px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: #3b82f6;
  transition: width 0.3s ease;
}

.progress-text {
  margin: 8px 0 0 0;
  font-size: 13px;
  color: #666;
  text-align: center;
}

.result-section {
  padding: 16px;
  background: #f8f9fa;
  border-radius: 8px;
}

.result-message {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px;
  border-radius: 4px;
  font-size: 14px;
  font-weight: 500;
}

.result-message.success {
  background: #d1fae5;
  color: #065f46;
}

.result-message.error {
  background: #fee2e2;
  color: #991b1b;
}

.result-icon {
  font-size: 18px;
  font-weight: bold;
}

.file-info {
  margin-top: 12px;
  padding: 12px;
  background: white;
  border-radius: 4px;
  font-size: 13px;
}

.file-info p {
  margin: 4px 0;
  color: #555;
}

.file-info strong {
  color: #333;
}
</style>
