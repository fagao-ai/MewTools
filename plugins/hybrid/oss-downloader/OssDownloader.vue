<template>
  <div class="oss-downloader">
    <!-- Header -->
    <div class="header">
      <div class="header-icon">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path d="M12 2L4 7v10l8 5 8-5V7l-8-5z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M12 12V22M12 12L4 7M12 12L20 7M4 17l8 5M20 17l-8 5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>
      <div class="header-text">
        <h1>OSS Downloader</h1>
        <p>Download files from object storage</p>
      </div>
    </div>

    <div class="content">
      <!-- Download Section -->
      <div class="section-wrapper">
        <div class="section-header">
          <h2>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M8 2v10M8 12L4 8M8 12l4-4M2 14h12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            Download
          </h2>
        </div>
        <div class="section-content download-section">
          <!-- Config Selector -->
          <div class="config-selector">
            <label>Configuration</label>
            <div class="config-select-wrapper">
              <select v-model="selectedConfigId" class="config-select" :disabled="savedConfigs.length === 0">
                <option v-if="savedConfigs.length === 0" value="">No configs</option>
                <option v-for="config in savedConfigs" :key="config.id" :value="config.id">
                  {{ config.name }}
                </option>
              </select>
              <button @click="openConfigManager" class="config-manage-btn" title="Manage configurations">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="M7 1v12M1 7h12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                </svg>
              </button>
            </div>
          </div>

          <div v-if="!selectedConfig" class="no-config-selected">
            <p>Click the + button to add a configuration</p>
          </div>
          <template v-else>

            <div class="form-group">
              <label>Object Key</label>
              <Select
                ref="objectKeySelect"
                v-model="objectKey"
                editable
                :options="selectedConfig?.prefixes || []"
                placeholder="folder/file.pdf"
                :fluid="true"
                class="object-key-select"
                empty-message="No prefixes configured"
              />
            </div>

            <div class="form-group">
              <label>Save Location</label>
              <div class="path-input-group">
                <input
                  v-model="savePath"
                  type="text"
                  placeholder="Select destination folder"
                  class="input"
                  @keyup.enter="downloadFile"
                />
                <button @click="selectSavePath" class="btn-browse" :disabled="downloading">
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                    <path d="M2 5h12M2 9h12M2 13h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                  </svg>
                </button>
              </div>
              <div class="quick-paths">
                <button @click="setQuickPath('downloads')" class="quick-path-btn">
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path d="M2 6h8M6 2v8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
                  </svg>
                  Downloads
                </button>
                <button @click="setQuickPath('desktop')" class="quick-path-btn">
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <rect x="1" y="2" width="10" height="8" rx="1" stroke="currentColor" stroke-width="1.5"/>
                  </svg>
                  Desktop
                </button>
                <button @click="setQuickPath('documents')" class="quick-path-btn">
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path d="M3 2h6l2 2v6H3V2z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
                  </svg>
                  Documents
                </button>
              </div>
            </div>

            <button
              @click="downloadFile"
              :disabled="!canDownload || downloading"
              class="btn-download"
            >
              <span v-if="!downloading">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M8 2v10M8 12L4 8M8 12l4-4M2 14h12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                Download File
              </span>
              <span v-else class="downloading">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="spin">
                  <circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="2" stroke-dasharray="16" stroke-linecap="round"/>
                </svg>
                Downloading...
              </span>
            </button>
          </template>
        </div>
      </div>

      <!-- Progress Section -->
      <div v-if="downloading" class="progress-section">
        <div class="progress-bar">
          <div class="progress-fill" :style="{ width: progress + '%' }">
            <div class="progress-glow"></div>
          </div>
        </div>
        <p class="progress-text">{{ progressText }}</p>
      </div>
    </div>

    <!-- Config Manager Modal -->
    <transition name="modal">
      <div v-if="showConfigManager" class="modal-overlay" @click.self="closeConfigManager">
        <div class="modal-content">
          <div class="modal-header">
            <h2>Manage Configurations</h2>
            <button class="modal-close" @click="closeConfigManager">
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                <path d="M14 4L4 14M4 4l10 10" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </button>
          </div>

          <div class="modal-body">
            <!-- Add/Edit Form -->
            <div class="config-form-section">
              <h3>{{ editingConfig ? 'Edit Configuration' : 'Add New Configuration' }}</h3>
              <div class="form-row">
                <div class="form-group half">
                  <label>Configuration Name</label>
                  <input
                    v-model="editingForm.name"
                    type="text"
                    placeholder="My S3 Bucket"
                    class="input"
                  />
                </div>
                <div class="form-group half">
                  <label>Storage Type</label>
                  <select v-model="editingForm.storageType" class="input-select">
                    <option value="s3">S3 / MinIO</option>
                    <option value="oss">Aliyun OSS</option>
                  </select>
                </div>
              </div>

              <div class="form-row">
                <div class="form-group half">
                  <label>Endpoint</label>
                  <input
                    v-model="editingForm.endpoint"
                    type="text"
                    :placeholder="editingForm.storageType === 'oss' ? 'oss-cn-hangzhou.aliyuncs.com' : 'https://s3.paodingai.com'"
                    class="input"
                  />
                </div>
                <div class="form-group half">
                  <label>Region</label>
                  <input
                    v-model="editingForm.region"
                    type="text"
                    placeholder="us-east-1"
                    class="input"
                  />
                </div>
              </div>

              <div class="form-group">
                <label>Bucket</label>
                <input
                  v-model="editingForm.bucket"
                  type="text"
                  placeholder="Your bucket name"
                  class="input"
                />
              </div>

              <div class="form-row">
                <div class="form-group half">
                  <label>Access Key ID</label>
                  <input
                    v-model="editingForm.accessKeyId"
                    type="text"
                    placeholder="AKIAIOSFODNN7EXAMPLE"
                    class="input"
                  />
                </div>
                <div class="form-group half">
                  <label>Access Key Secret</label>
                  <input
                    v-model="editingForm.accessKeySecret"
                    type="password"
                    placeholder="••••••••••••••••"
                    class="input"
                  />
                </div>
              </div>

              <div v-if="editingForm.storageType === 's3'" class="form-group">
                <label class="checkbox-wrapper">
                  <input type="checkbox" v-model="editingForm.enableVirtualHostStyle" />
                  <span>Virtual Host Style</span>
                </label>
              </div>

              <!-- Prefix management -->
              <div class="form-group">
                <label>Key Prefixes <span class="label-hint">（下载时可快速选择）</span></label>
                <div v-if="editingForm.prefixes?.length" class="prefix-list">
                  <div v-for="(prefix, i) in editingForm.prefixes" :key="i" class="prefix-tag">
                    <span class="prefix-tag-text">{{ prefix }}</span>
                    <button @click="removePrefix(i)" class="prefix-tag-remove" title="Remove">×</button>
                  </div>
                </div>
                <div class="prefix-add-row">
                  <input
                    v-model="newPrefix"
                    type="text"
                    placeholder="e.g. docs/"
                    class="input"
                    @keyup.enter="addPrefix"
                  />
                  <button @click="addPrefix" class="btn-add-prefix">Add</button>
                </div>
              </div>

              <div class="form-actions">
                <button v-if="editingConfig" @click="updateConfig" class="btn-primary">
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <path d="M11 7l-5 5M6 12l5-5M11 7L6 2M6 2l5 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                  Update
                </button>
                <button v-else @click="addConfig" class="btn-primary">
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <path d="M7 1v12M1 7h12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                  </svg>
                  Add Configuration
                </button>
                <button v-if="editingConfig" @click="cancelEdit" class="btn-secondary">
                  Cancel
                </button>
              </div>
            </div>

            <!-- Saved Configs List -->
            <div v-if="savedConfigs.length > 0" class="saved-configs-section">
              <h3>Saved Configurations</h3>
              <div class="saved-configs-list">
                <div
                  v-for="config in savedConfigs"
                  :key="config.id"
                  class="saved-config-item"
                  :class="{ editing: editingConfig?.id === config.id }"
                >
                  <div class="saved-config-info">
                    <div class="saved-config-name">{{ config.name }}</div>
                    <div class="saved-config-details">
                      {{ config.storageType.toUpperCase() }} · {{ config.bucket }} · {{ config.endpoint }}
                    </div>
                  </div>
                  <div class="saved-config-actions">
                    <button @click="startEdit(config)" class="action-btn edit" title="Edit">
                      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                        <path d="M3 11h8M8 7l3-3 2 2-3 3-2-2 3-3z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                      </svg>
                    </button>
                    <button @click="deleteConfig(config.id)" class="action-btn delete" title="Delete">
                      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                        <path d="M3 4h8M5 4v8M9 4v8M2 4h10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from 'vue';
import { open } from '@tauri-apps/plugin-dialog';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { downloadDir, documentDir, desktopDir } from '@tauri-apps/api/path';
import type { PluginContext } from '@mewtools/plugin-sdk';
import Select from 'primevue/select';

const props = defineProps<{
  context: PluginContext;
}>();

interface OssConfig {
  id: string;
  name: string;
  storageType: 'oss' | 's3';
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  accessKeySecret: string;
  region?: string;
  enableVirtualHostStyle?: boolean;
  prefixes?: string[];
}

const objectKeySelect = ref<any>(null);

const savedConfigs = ref<OssConfig[]>([]);
const selectedConfigId = ref<string | null>(null);
const objectKey = ref('');
const savePath = ref('');
const downloading = ref(false);
const progress = ref(0);
const progressText = ref('');

// Config Manager state
const showConfigManager = ref(false);
const editingConfig = ref<OssConfig | null>(null);
const newPrefix = ref('');
const editingForm = ref<OssConfig>({
  id: '',
  name: '',
  storageType: 's3',
  endpoint: '',
  bucket: '',
  accessKeyId: '',
  accessKeySecret: '',
  region: 'us-east-1',
  enableVirtualHostStyle: false,
  prefixes: [],
});

const selectedConfig = computed(() => {
  return savedConfigs.value.find(c => c.id === selectedConfigId.value) || null;
});

// Auto-select first prefix when config changes
watch(selectedConfig, (config) => {
  if (config?.prefixes?.length) {
    objectKey.value = config.prefixes[0];
  } else {
    objectKey.value = '';
  }
});

const canDownload = computed(() => {
  return selectedConfig.value && objectKey.value && savePath.value;
});

onMounted(async () => {
  await loadSavedConfigs();
  savePath.value = await downloadDir();
  await nextTick();
  // Focus the editable input inside the Select component
  objectKeySelect.value?.$el?.querySelector('input')?.focus();
});

const loadSavedConfigs = async () => {
  try {
    const configs = await props.context.storage.get<OssConfig[]>('oss_configs');
    if (configs) {
      savedConfigs.value = configs;
      // Auto-select first config if available and none selected
      if (configs.length > 0 && !selectedConfigId.value) {
        selectedConfigId.value = configs[0].id;
      }
    }
  } catch (error) {
    console.error('[OSS] Failed to load configs:', error);
  }
};

const saveConfigs = async () => {
  try {
    await props.context.storage.set('oss_configs', savedConfigs.value);
  } catch (error) {
    console.error('[OSS] Failed to save configs:', error);
  }
};

const selectConfig = (id: string) => {
  selectedConfigId.value = id;
};

const openConfigManager = () => {
  showConfigManager.value = true;
  resetEditingForm();
};

const closeConfigManager = () => {
  showConfigManager.value = false;
  resetEditingForm();
};

const resetEditingForm = () => {
  editingConfig.value = null;
  newPrefix.value = '';
  editingForm.value = {
    id: '',
    name: '',
    storageType: 's3',
    endpoint: '',
    bucket: '',
    accessKeyId: '',
    accessKeySecret: '',
    region: 'us-east-1',
    enableVirtualHostStyle: false,
    prefixes: [],
  };
};

const addConfig = () => {
  if (!editingForm.value.name || !editingForm.value.endpoint || !editingForm.value.bucket) {
    props.context.ui.notify('Please fill in required fields', 'error');
    return;
  }

  const newConfig: OssConfig = {
    ...editingForm.value,
    id: Date.now().toString(),
  };

  savedConfigs.value.push(newConfig);
  saveConfigs();

  // Auto-select if it's the first config
  if (savedConfigs.value.length === 1) {
    selectedConfigId.value = newConfig.id;
  }

  props.context.ui.notify(`Configuration "${newConfig.name}" added`, 'success');
  resetEditingForm();
};

const startEdit = (config: OssConfig) => {
  editingConfig.value = config;
  editingForm.value = { ...config, prefixes: [...(config.prefixes || [])] };
};

const updateConfig = () => {
  if (!editingConfig.value) return;

  const index = savedConfigs.value.findIndex(c => c.id === editingConfig.value!.id);
  if (index !== -1) {
    savedConfigs.value[index] = { ...editingForm.value, id: editingConfig.value!.id };
    saveConfigs();

    props.context.ui.notify(`Configuration "${editingForm.value.name}" updated`, 'success');
    resetEditingForm();
  }
};

const cancelEdit = () => {
  resetEditingForm();
};

const addPrefix = () => {
  const val = newPrefix.value.trim();
  if (!val) return;
  if (!editingForm.value.prefixes) editingForm.value.prefixes = [];
  if (!editingForm.value.prefixes.includes(val)) {
    editingForm.value.prefixes.push(val);
  }
  newPrefix.value = '';
};

const removePrefix = (index: number) => {
  editingForm.value.prefixes?.splice(index, 1);
};

const deleteConfig = (id: string) => {
  const index = savedConfigs.value.findIndex(c => c.id === id);
  if (index !== -1) {
    const config = savedConfigs.value[index];
    savedConfigs.value.splice(index, 1);
    saveConfigs();

    // Clear selection if deleted config was selected
    if (selectedConfigId.value === id) {
      selectedConfigId.value = savedConfigs.value.length > 0 ? savedConfigs.value[0].id : null;
    }

    props.context.ui.notify(`Configuration "${config.name}" deleted`, 'success');
  }
};

const setQuickPath = async (pathType: 'downloads' | 'documents' | 'desktop') => {
  try {
    let path = '';
    switch (pathType) {
      case 'downloads':
        path = await downloadDir();
        break;
      case 'documents':
        path = await documentDir();
        break;
      case 'desktop':
        path = await desktopDir();
        break;
    }

    if (path) {
      savePath.value = path;
    }
  } catch (error: any) {
    console.error('[OSS] Failed to get quick path:', error);
    props.context.ui.notify(`Failed to get path: ${error.message}`, 'error');
  }
};

const selectSavePath = async () => {
  if (downloading.value) return;

  try {
    const window = getCurrentWindow();
    const wasAlwaysOnTop = await window.isAlwaysOnTop();

    if (wasAlwaysOnTop) {
      await window.setAlwaysOnTop(false);
    }

    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: 'Select destination folder',
      });

      if (selected) {
        savePath.value = selected as string;
      }
    } finally {
      if (wasAlwaysOnTop) {
        await window.setAlwaysOnTop(true);
      }
    }
  } catch (error: any) {
    console.error('[OSS] Failed to select path:', error);
    props.context.ui.notify(`Failed to open folder dialog: ${error.message}`, 'error');
  }
};

const downloadFile = async () => {
  if (!canDownload.value || !selectedConfig.value) return;

  downloading.value = true;
  progress.value = 0;
  progressText.value = 'Starting download...';

  try {
    const config = selectedConfig.value;
    const response = await props.context.plugins.invoke('oss-downloader', 'download', {
      storage_type: config.storageType,
      endpoint: config.endpoint,
      bucket: config.bucket,
      access_key_id: config.accessKeyId,
      access_key_secret: config.accessKeySecret,
      object_key: objectKey.value,
      save_path: savePath.value,
      region: config.region,
      enable_virtual_host_style: config.enableVirtualHostStyle,
    });

    if (response.success) {
      progress.value = 100;
      const filePath = response.file_path;
      const fileSize = response.file_size;
      props.context.ui.notify(`Downloaded ${formatFileSize(fileSize || 0)} to ${filePath}`, 'success');
    } else {
      props.context.ui.notify(response.error || 'Download failed', 'error');
    }
  } catch (error: any) {
    const errorMessage = error.message || error;
    props.context.ui.notify(`Download failed: ${errorMessage}`, 'error');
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
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: linear-gradient(135deg, #1e1b4b 0%, #111827 100%);
}

/* Header */
.header {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px 24px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  flex-shrink: 0;
  background: linear-gradient(180deg, rgba(139, 92, 246, 0.1) 0%, transparent 100%);
}

.header-icon {
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #8b5cf6, #6366f1);
  border-radius: 12px;
  color: white;
  box-shadow: 0 4px 12px rgba(139, 92, 246, 0.3);
}

.header-text h1 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.95);
  letter-spacing: -0.02em;
}

.header-text p {
  margin: 2px 0 0 0;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.4);
}

/* Content */
.content {
  flex: 1;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow: visible;
}

/* Section Wrapper */
.section-wrapper {
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.02);
  backdrop-filter: blur(10px);
  overflow: hidden;
}

/* Config Selector */
.config-selector {
  margin-bottom: 16px;
}

.config-select-wrapper {
  display: flex;
  gap: 8px;
}

.config-select {
  flex: 1;
  padding: 10px 12px;
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.9);
  transition: all 0.2s;
  outline: none;
  cursor: pointer;
  appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg width='12' height='12' viewBox='0 0 12 12' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M2 4L6 8L10 4' stroke='rgba(255,255,255,0.4)' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 10px center;
  padding-right: 32px;
}

.config-select:focus {
  border-color: rgba(139, 92, 246, 0.5);
  box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.1);
}

.config-select:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.config-manage-btn {
  width: 38px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(139, 92, 246, 0.15);
  border: 1px solid rgba(139, 92, 246, 0.3);
  border-radius: 8px;
  color: rgba(255, 255, 255, 0.8);
  cursor: pointer;
  transition: all 0.2s;
}

.config-manage-btn:hover {
  background: rgba(139, 92, 246, 0.25);
  border-color: rgba(139, 92, 246, 0.5);
  color: white;
}

.section-header {
  padding: 12px 16px;
  background: rgba(255, 255, 255, 0.03);
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.section-header h2 {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.5);
  text-transform: uppercase;
  letter-spacing: 0.1em;
  display: flex;
  align-items: center;
  gap: 8px;
}

.section-header h2 svg {
  opacity: 0.6;
}

.section-content {
  padding: 16px;
}

/* Download Section */
.no-config-selected {
  text-align: center;
  padding: 24px;
  color: rgba(255, 255, 255, 0.4);
  font-size: 13px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.form-group.half {
  flex: 1;
}

.form-row {
  display: flex;
  gap: 12px;
}

.form-group label {
  font-size: 12px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.6);
}

.input {
  padding: 10px 12px;
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.9);
  transition: all 0.2s;
  outline: none;
}

.input:focus {
  border-color: rgba(139, 92, 246, 0.5);
  box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.1);
}

.input::placeholder {
  color: rgba(255, 255, 255, 0.3);
}

.input-select {
  padding: 10px 12px;
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.9);
  transition: all 0.2s;
  outline: none;
  cursor: pointer;
  appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg width='12' height='12' viewBox='0 0 12 12' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M2 4L6 8L10 4' stroke='rgba(255,255,255,0.4)' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 10px center;
  padding-right: 32px;
}

.input-select:focus {
  border-color: rgba(139, 92, 246, 0.5);
  box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.1);
}

.path-input-group {
  display: flex;
  gap: 8px;
}

.path-input-group .input {
  flex: 1;
}

.checkbox-wrapper {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  user-select: none;
  padding: 8px 0;
}

.checkbox-wrapper input[type="checkbox"] {
  width: 18px;
  height: 18px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(0, 0, 0, 0.3);
  cursor: pointer;
  appearance: none;
  position: relative;
  transition: all 0.2s;
}

.checkbox-wrapper input[type="checkbox"]:checked {
  background: linear-gradient(135deg, #8b5cf6, #6366f1);
  border-color: transparent;
}

.checkbox-wrapper input[type="checkbox"]:checked::after {
  content: '';
  position: absolute;
  left: 5px;
  top: 1px;
  width: 5px;
  height: 9px;
  border: solid white;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}

.checkbox-wrapper span {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.7);
}

.form-actions {
  display: flex;
  gap: 10px;
  margin-top: 8px;
}

.btn-primary,
.btn-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 16px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
  border: none;
  outline: none;
}

.btn-primary {
  background: linear-gradient(135deg, #8b5cf6, #6366f1);
  color: white;
  box-shadow: 0 4px 12px rgba(139, 92, 246, 0.3);
}

.btn-primary:hover {
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(139, 92, 246, 0.4);
}

.btn-secondary {
  background: rgba(255, 255, 255, 0.05);
  color: rgba(255, 255, 255, 0.7);
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.btn-secondary:hover {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.15);
}

.btn-browse {
  padding: 10px;
  background: rgba(255, 255, 255, 0.05);
  color: rgba(255, 255, 255, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-browse:hover:not(:disabled) {
  background: rgba(139, 92, 246, 0.2);
  border-color: rgba(139, 92, 246, 0.3);
  color: white;
}

.btn-browse:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-download {
  width: 100%;
  margin-top: 12px;
  padding: 12px 16px;
  background: linear-gradient(135deg, #22d3ee, #8b5cf6);
  color: white;
  font-size: 14px;
  font-weight: 500;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
  box-shadow: 0 4px 16px rgba(34, 211, 238, 0.25);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.btn-download:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 6px 20px rgba(34, 211, 238, 0.35);
}

.btn-download:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none;
  box-shadow: none;
}

.btn-download .downloading {
  display: flex;
  align-items: center;
  gap: 8px;
}

.btn-download .spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.quick-paths {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.quick-path-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  font-size: 11px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.5);
  cursor: pointer;
  transition: all 0.2s;
}

.quick-path-btn:hover {
  background: rgba(139, 92, 246, 0.15);
  border-color: rgba(139, 92, 246, 0.3);
  color: rgba(255, 255, 255, 0.8);
}

.quick-path-btn:active {
  transform: scale(0.96);
}

/* Progress Section */
.progress-section {
  padding: 16px;
  background: rgba(0, 0, 0, 0.2);
  border-radius: 10px;
  border: 1px solid rgba(139, 92, 246, 0.2);
}

.progress-bar {
  width: 100%;
  height: 6px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 3px;
  overflow: hidden;
  position: relative;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #22d3ee, #8b5cf6);
  border-radius: 3px;
  transition: width 0.3s ease;
  position: relative;
}

.progress-glow {
  position: absolute;
  right: 0;
  top: 0;
  bottom: 0;
  width: 20px;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.5));
  animation: shimmer 1.5s infinite;
}

@keyframes shimmer {
  0% { transform: translateX(-20px); }
  100% { transform: translateX(20px); }
}

.progress-text {
  margin: 10px 0 0 0;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.5);
  text-align: center;
}

/* Modal */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 20px;
}

.modal-content {
  width: 100%;
  max-width: 560px;
  max-height: calc(100vh - 40px);
  background: linear-gradient(180deg, rgba(30, 27, 75, 0.98), rgba(17, 24, 39, 0.98));
  border: 1px solid rgba(139, 92, 246, 0.3);
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}

.modal-header h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.95);
}

.modal-close {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  color: rgba(255, 255, 255, 0.5);
  cursor: pointer;
  border-radius: 8px;
  transition: all 0.2s;
}

.modal-close:hover {
  background: rgba(255, 255, 255, 0.1);
  color: white;
}

.modal-body {
  flex: 1;
  overflow-y: auto;
  padding: 20px 24px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.modal-body::-webkit-scrollbar {
  width: 6px;
}

.modal-body::-webkit-scrollbar-track {
  background: transparent;
}

.modal-body::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 3px;
}

.modal-body::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.15);
}

.config-form-section h3,
.saved-configs-section h3 {
  margin: 0 0 16px 0;
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.8);
}

.saved-configs-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.saved-config-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  transition: all 0.2s;
}

.saved-config-item.editing {
  border-color: rgba(139, 92, 246, 0.4);
  background: rgba(139, 92, 246, 0.1);
}

.saved-config-info {
  flex: 1;
  min-width: 0;
}

.saved-config-name {
  font-size: 14px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.9);
  margin-bottom: 2px;
}

.saved-config-details {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.4);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.saved-config-actions {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}

.action-btn {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
  color: rgba(255, 255, 255, 0.5);
}

.action-btn.edit:hover {
  background: rgba(34, 211, 238, 0.15);
  color: #22d3ee;
}

.action-btn.delete:hover {
  background: rgba(239, 68, 68, 0.15);
  color: #ef4444;
}

/* PrimeVue Select overrides to match dark theme */
:deep(.object-key-select.p-select) {
  width: 100%;
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  transition: all 0.2s;
}
:deep(.object-key-select.p-select:not(.p-disabled):hover) {
  border-color: rgba(139, 92, 246, 0.5);
}
:deep(.object-key-select.p-select.p-focus) {
  border-color: rgba(139, 92, 246, 0.5);
  box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.1);
  outline: none;
}
:deep(.object-key-select .p-select-label),
:deep(.object-key-select .p-select-label.p-placeholder),
:deep(.object-key-select input) {
  padding: 10px 12px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.9);
  background: transparent;
  border: none;
  outline: none;
}
:deep(.object-key-select .p-select-label.p-placeholder) {
  color: rgba(255, 255, 255, 0.3);
}
:deep(.object-key-select .p-select-dropdown) {
  color: rgba(255, 255, 255, 0.4);
}
:deep(.p-select-overlay) {
  background: #1e1b4b;
  border: 1px solid rgba(139, 92, 246, 0.3);
  border-radius: 8px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
}
:deep(.p-select-option) {
  padding: 8px 12px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.8);
  border-radius: 4px;
  margin: 2px 4px;
}
:deep(.p-select-option:hover),
:deep(.p-select-option.p-focus) {
  background: rgba(139, 92, 246, 0.2);
  color: white;
}
:deep(.p-select-option.p-selected) {
  background: rgba(139, 92, 246, 0.3);
  color: white;
}
:deep(.p-select-empty-message) {
  padding: 8px 12px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.3);
}

/* Prefix management */
.label-hint {
  font-size: 11px;
  font-weight: 400;
  color: rgba(255, 255, 255, 0.3);
  margin-left: 4px;
}
.prefix-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}
.prefix-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px 4px 10px;
  background: rgba(139, 92, 246, 0.15);
  border: 1px solid rgba(139, 92, 246, 0.3);
  border-radius: 6px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.8);
}
.prefix-tag-text {
  font-family: monospace;
}
.prefix-tag-remove {
  width: 16px;
  height: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  color: rgba(255, 255, 255, 0.4);
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  border-radius: 3px;
  padding: 0;
  transition: all 0.15s;
}
.prefix-tag-remove:hover {
  color: #ef4444;
  background: rgba(239, 68, 68, 0.1);
}
.prefix-add-row {
  display: flex;
  gap: 8px;
}
.prefix-add-row .input {
  flex: 1;
  font-family: monospace;
  font-size: 12px;
}
.btn-add-prefix {
  flex-shrink: 0;
  padding: 10px 14px;
  background: rgba(139, 92, 246, 0.15);
  border: 1px solid rgba(139, 92, 246, 0.3);
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.8);
  cursor: pointer;
  transition: all 0.2s;
}
.btn-add-prefix:hover {
  background: rgba(139, 92, 246, 0.25);
  border-color: rgba(139, 92, 246, 0.5);
  color: white;
}


.modal-enter-active,
.modal-leave-active {
  transition: all 0.2s ease;
}

.modal-enter-active .modal-content,
.modal-leave-active .modal-content {
  transition: all 0.2s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

.modal-enter-from .modal-content,
.modal-leave-to .modal-content {
  transform: scale(0.95);
  opacity: 0;
}

.modal-enter-to .modal-content,
.modal-leave-from .modal-content {
  transform: scale(1);
  opacity: 1;
}
</style>
