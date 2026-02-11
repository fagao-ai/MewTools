<template>
  <div class="image-converter">
    <div class="header">
      <h2>Image Converter</h2>
      <p>Convert images between PNG, JPEG, and WebP formats</p>
    </div>

    <div class="content">
      <!-- File Input -->
      <div class="input-section">
        <input
          ref="fileInput"
          type="file"
          accept="image/*"
          @change="handleFileSelect"
          style="display: none"
        />
        <button @click="selectFile" class="select-btn">
          Select Image
        </button>
        <span v-if="selectedFile" class="file-name">{{ selectedFile.name }}</span>
      </div>

      <!-- Preview -->
      <div v-if="imagePreview" class="preview-section">
        <h3>Original Image</h3>
        <img :src="imagePreview" alt="Preview" class="preview-image" />
        <p class="image-info">{{ originalFormat }} • {{ formatFileSize(originalSize) }}</p>
      </div>

      <!-- Format Selection -->
      <div v-if="imagePreview" class="format-section">
        <h3>Convert To</h3>
        <div class="format-buttons">
          <button
            v-for="format in supportedFormats"
            :key="format"
            :class="['format-btn', { active: targetFormat === format }]"
            @click="targetFormat = format"
          >
            {{ format.toUpperCase() }}
          </button>
        </div>
      </div>

      <!-- Convert Button -->
      <div v-if="imagePreview" class="action-section">
        <button
          @click="convertImage"
          :disabled="converting || !targetFormat"
          class="convert-btn"
        >
          {{ converting ? 'Converting...' : 'Convert Image' }}
        </button>
      </div>

      <!-- Result -->
      <div v-if="convertedImage" class="result-section">
        <h3>Converted Image</h3>
        <img :src="convertedImage" alt="Converted" class="preview-image" />
        <p class="image-info">{{ targetFormat.toUpperCase() }} • {{ formatFileSize(convertedSize) }}</p>
        <button @click="downloadImage" class="download-btn">
          Download
        </button>
      </div>

      <!-- Error -->
      <div v-if="error" class="error-section">
        <p class="error-message">{{ error }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import type { PluginContext } from '../../../src/types/plugin';

const props = defineProps<{
  context: PluginContext;
}>();

const fileInput = ref<HTMLInputElement>();
const selectedFile = ref<File | null>(null);
const imagePreview = ref<string>('');
const originalFormat = ref<string>('');
const originalSize = ref<number>(0);

const supportedFormats = ['png', 'jpeg', 'webp'];
const targetFormat = ref<string>('');

const converting = ref(false);
const convertedImage = ref<string>('');
const convertedSize = ref<number>(0);
const error = ref<string>('');

const selectFile = () => {
  fileInput.value?.click();
};

const handleFileSelect = (event: Event) => {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];

  if (!file) return;

  selectedFile.value = file;
  originalFormat.value = file.type.split('/')[1].toUpperCase();
  originalSize.value = file.size;
  error.value = '';
  convertedImage.value = '';

  // Create preview
  const reader = new FileReader();
  reader.onload = (e) => {
    imagePreview.value = e.target?.result as string;
  };
  reader.readAsDataURL(file);
};

const convertImage = async () => {
  if (!selectedFile.value || !targetFormat.value) return;

  converting.value = true;
  error.value = '';

  try {
    // Read file as base64
    const reader = new FileReader();
    const base64Promise = new Promise<string>((resolve, reject) => {
      reader.onload = () => {
        const result = reader.result as string;
        // Remove data URL prefix (e.g., "data:image/png;base64,")
        const base64 = result.split(',')[1];
        resolve(base64);
      };
      reader.onerror = reject;
    });

    reader.readAsDataURL(selectedFile.value);
    const imageData = await base64Promise;

    // Call backend plugin via plugins.invoke()
    console.log('[ImageConverter] Calling backend convert command');
    const result = await props.context.plugins.invoke('image-converter', 'convert', {
      image_data: imageData,
      format: targetFormat.value,
    });

    console.log('[ImageConverter] Conversion result:', result);

    if (result.success && result.data) {
      // Display converted image
      convertedImage.value = `data:image/${targetFormat.value};base64,${result.data}`;
      convertedSize.value = result.size_bytes;
    } else {
      error.value = result.error || 'Conversion failed';
    }
  } catch (err) {
    console.error('[ImageConverter] Conversion error:', err);
    error.value = err instanceof Error ? err.message : 'Failed to convert image';
  } finally {
    converting.value = false;
  }
};

const downloadImage = () => {
  if (!convertedImage.value) return;

  const link = document.createElement('a');
  link.href = convertedImage.value;
  link.download = `converted.${targetFormat.value}`;
  link.click();
};

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};
</script>

<style scoped>
.image-converter {
  padding: 20px;
  max-width: 100%;
}

.header {
  margin-bottom: 24px;
}

.header h2 {
  margin: 0 0 8px 0;
  font-size: 24px;
  color: #333;
}

.header p {
  margin: 0;
  font-size: 14px;
  color: #666;
}

.content {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.input-section {
  display: flex;
  align-items: center;
  gap: 12px;
}

.select-btn {
  padding: 10px 20px;
  background: #3b82f6;
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 14px;
  cursor: pointer;
  transition: background 0.2s;
}

.select-btn:hover {
  background: #2563eb;
}

.file-name {
  font-size: 14px;
  color: #666;
}

.preview-section,
.result-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.preview-section h3,
.result-section h3,
.format-section h3 {
  margin: 0;
  font-size: 16px;
  color: #333;
}

.preview-image {
  max-width: 100%;
  max-height: 200px;
  object-fit: contain;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
}

.image-info {
  margin: 0;
  font-size: 12px;
  color: #666;
}

.format-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.format-buttons {
  display: flex;
  gap: 8px;
}

.format-btn {
  padding: 8px 16px;
  background: #f3f4f6;
  border: 2px solid transparent;
  border-radius: 6px;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.format-btn:hover {
  background: #e5e7eb;
}

.format-btn.active {
  background: #dbeafe;
  border-color: #3b82f6;
  color: #3b82f6;
  font-weight: 600;
}

.action-section {
  display: flex;
  gap: 12px;
}

.convert-btn {
  padding: 12px 24px;
  background: #10b981;
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s;
}

.convert-btn:hover:not(:disabled) {
  background: #059669;
}

.convert-btn:disabled {
  background: #9ca3af;
  cursor: not-allowed;
}

.download-btn {
  padding: 10px 20px;
  background: #8b5cf6;
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 14px;
  cursor: pointer;
  transition: background 0.2s;
}

.download-btn:hover {
  background: #7c3aed;
}

.error-section {
  padding: 12px;
  background: #fee2e2;
  border: 1px solid #fecaca;
  border-radius: 6px;
}

.error-message {
  margin: 0;
  color: #dc2626;
  font-size: 14px;
}
</style>
