<template>
  <div class="color-picker">
    <div class="color-preview" :style="{ backgroundColor: hexColor }"></div>

    <div class="color-input">
      <input
        v-model="hexColor"
        type="color"
        class="native-picker"
      />
      <input
        v-model="hexInput"
        type="text"
        placeholder="#000000"
        class="text-input"
        @input="updateFromHex"
      />
    </div>

    <div class="color-formats">
      <div class="format-group">
        <label>HEX</label>
        <div class="format-value" @click="copyToClipboard(hexColor)">
          {{ hexColor }}
          <span class="copy-hint">Click to copy</span>
        </div>
      </div>

      <div class="format-group">
        <label>RGB</label>
        <div class="format-value" @click="copyToClipboard(rgbString)">
          {{ rgbString }}
          <span class="copy-hint">Click to copy</span>
        </div>
      </div>

      <div class="format-group">
        <label>HSL</label>
        <div class="format-value" @click="copyToClipboard(hslString)">
          {{ hslString }}
          <span class="copy-hint">Click to copy</span>
        </div>
      </div>

      <div class="format-group">
        <label>RGBA</label>
        <div class="format-value" @click="copyToClipboard(rgbaString)">
          {{ rgbaString }}
          <span class="copy-hint">Click to copy</span>
        </div>
      </div>
    </div>

    <div v-if="copied" class="toast">Copied to clipboard!</div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';

interface Props {
  pluginId: string;
  query?: string;
}

const props = defineProps<Props>();

const hexColor = ref('#3b82f6');
const hexInput = ref('#3b82f6');
const copied = ref(false);

// Parse color from query
watch(() => props.query, (newQuery) => {
  if (newQuery && newQuery.startsWith('#')) {
    const color = newQuery.trim();
    if (/^#[0-9A-Fa-f]{6}$/.test(color)) {
      hexColor.value = color.toUpperCase();
      hexInput.value = color.toUpperCase();
    }
  }
}, { immediate: true });

const rgb = computed(() => {
  const hex = hexColor.value.replace('#', '');
  return {
    r: parseInt(hex.substring(0, 2), 16),
    g: parseInt(hex.substring(2, 4), 16),
    b: parseInt(hex.substring(4, 6), 16),
  };
});

const rgbString = computed(() => {
  return `rgb(${rgb.value.r}, ${rgb.value.g}, ${rgb.value.b})`;
});

const rgbaString = computed(() => {
  return `rgba(${rgb.value.r}, ${rgb.value.g}, ${rgb.value.b}, 1)`;
});

const hsl = computed(() => {
  const r = rgb.value.r / 255;
  const g = rgb.value.g / 255;
  const b = rgb.value.b / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
});

const hslString = computed(() => {
  return `hsl(${hsl.value.h}, ${hsl.value.s}%, ${hsl.value.l}%)`;
});

function updateFromHex() {
  const cleaned = hexInput.value.replace(/[^0-9A-Fa-f#]/g, '');
  if (/^#[0-9A-Fa-f]{6}$/.test(cleaned)) {
    hexColor.value = cleaned.toUpperCase();
  }
}

watch(hexColor, (newColor) => {
  hexInput.value = newColor;
});

async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 2000);
  } catch (err) {
    console.error('Failed to copy:', err);
  }
}
</script>

<style scoped>
.color-picker {
  padding: 20px;
}

.color-preview {
  width: 100%;
  height: 120px;
  border-radius: 12px;
  margin-bottom: 20px;
  box-shadow: 0 8px 16px rgba(0, 0, 0, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.color-input {
  display: flex;
  gap: 12px;
  margin-bottom: 20px;
  align-items: center;
}

.native-picker {
  width: 60px;
  height: 40px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 16px;
  cursor: pointer;
  background: transparent;
}

.text-input {
  flex: 1;
  padding: 12px 16px;
  background: rgba(18, 18, 18, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  font-size: 16px;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  text-transform: uppercase;
  color: white;
  transition: all 200ms;
}

.text-input::placeholder {
  color: #707070;
}

.text-input:focus {
  outline: none;
  border-color: #3B82F6;
  box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.5);
}

.color-formats {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.format-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.format-group label {
  font-size: 12px;
  font-weight: 600;
  color: #A0A0A0;
  text-transform: uppercase;
}

.format-value {
  padding: 12px 16px;
  background: rgba(18, 18, 18, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 14px;
  cursor: pointer;
  position: relative;
  transition: all 200ms;
  color: white;
}

.format-value:hover {
  background: rgba(30, 30, 30, 0.85);
  border-color: rgba(255, 255, 255, 0.15);
}

.format-value .copy-hint {
  position: absolute;
  right: 16px;
  font-size: 11px;
  color: #707070;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}

.toast {
  position: fixed;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(30, 30, 30, 0.85);
  backdrop-filter: blur(24px);
  border: 1px solid rgba(255, 255, 255, 0.2);
  color: white;
  padding: 12px 24px;
  border-radius: 16px;
  font-size: 14px;
  box-shadow: 0 12px 24px rgba(0, 0, 0, 0.7);
  animation: slideUp 300ms ease-out;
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
