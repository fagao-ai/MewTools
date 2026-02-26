<template>
  <div class="color-picker">
    <!-- Hero Section with dynamic icon color -->
    <div class="color-hero">
      <div class="hero-icon" :style="{ color: hexColor }">🎨</div>
      <h2>Color Picker</h2>
      <p>Convert and preview colors</p>
    </div>

    <!-- Cosmic preview -->
    <div class="preview-wrapper cosmic-border">
      <div class="color-preview" :style="{ backgroundColor: hexColor }"></div>
    </div>

    <!-- Input section -->
    <div class="input-section card">
      <div class="input-row">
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
    </div>

    <!-- Format cards grid -->
    <div class="formats-grid">
      <div class="format-card card" @click="copyToClipboard(hexColor)">
        <div class="format-label">HEX</div>
        <div class="format-value">{{ hexColor }}</div>
        <div class="copy-hint">Click to copy</div>
      </div>

      <div class="format-card card" @click="copyToClipboard(rgbString)">
        <div class="format-label">RGB</div>
        <div class="format-value">{{ rgbString }}</div>
        <div class="copy-hint">Click to copy</div>
      </div>

      <div class="format-card card" @click="copyToClipboard(hslString)">
        <div class="format-label">HSL</div>
        <div class="format-value">{{ hslString }}</div>
        <div class="copy-hint">Click to copy</div>
      </div>

      <div class="format-card card" @click="copyToClipboard(rgbaString)">
        <div class="format-label">RGBA</div>
        <div class="format-value">{{ rgbaString }}</div>
        <div class="copy-hint">Click to copy</div>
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
  padding: 16px;
  display: flex;
  flex-direction: column;
  height: 100%;
  gap: 16px;
  overflow-y: auto;
  background: linear-gradient(135deg, #1e1b4b 0%, #111827 100%);
  box-sizing: border-box;
}

/* Hero Section */
.color-hero {
  text-align: center;
  padding: 16px 16px 12px;
  margin-bottom: 4px;
}

.hero-icon {
  font-size: 38px;
  margin-bottom: 10px;
  display: inline-block;
  filter: drop-shadow(0 0 20px rgba(34, 211, 238, 0.4));
  transition: color 180ms ease;
}

.color-hero h2 {
  font-size: 20px;
  font-weight: 700;
  color: white;
  margin: 0 0 4px 0;
  letter-spacing: -0.02em;
}

.color-hero p {
  font-size: 13px;
  color: rgba(165, 180, 252, 0.7);
  margin: 0;
}

/* Card Styles */
.card {
  background: rgba(30, 27, 75, 0.6);
  backdrop-filter: blur(20px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  padding: 16px;
  box-shadow:
    0 4px 16px rgba(0, 0, 0, 0.3),
    0 0 20px rgba(34, 211, 238, 0.1);
}

/* Cosmic Glow Border */
.cosmic-border {
  position: relative;
}

.cosmic-border::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1px;
  background: linear-gradient(135deg, #22D3EE, #8B5CF6);
  opacity: 0.5;
  pointer-events: none;
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
}

/* Color Preview */
.preview-wrapper {
  width: 100%;
  position: relative;
  z-index: 1;
}

.color-preview {
  width: 100%;
  height: 140px;
  border-radius: 16px;
  box-shadow:
    0 8px 32px rgba(0, 0, 0, 0.6),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.15);
  position: relative;
  overflow: hidden;
}

.color-preview::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.1), transparent);
  pointer-events: none;
}

/* Input Section */
.input-section {
  padding: 14px;
}

.input-row {
  display: flex;
  gap: 12px;
  align-items: center;
}

.native-picker {
  width: 60px;
  height: 44px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 12px;
  cursor: pointer;
  background: rgba(17, 24, 39, 0.7);
  backdrop-filter: blur(12px);
  transition: all 180ms ease;
}

.native-picker:hover {
  border-color: rgba(34, 211, 238, 0.3);
  box-shadow: 0 0 20px rgba(34, 211, 238, 0.2);
}

.text-input {
  flex: 1;
  padding: 12px 16px;
  background: rgba(17, 24, 39, 0.7);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  font-size: 16px;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  text-transform: uppercase;
  color: white;
  transition: all 180ms ease;
}

.text-input::placeholder {
  color: rgba(165, 180, 252, 0.4);
}

.text-input:focus {
  outline: none;
  border-color: rgba(34, 211, 238, 0.4);
  box-shadow: 0 0 20px rgba(34, 211, 238, 0.2);
}

/* Format Cards Grid */
.formats-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.format-card {
  padding: 14px;
  cursor: pointer;
  position: relative;
  overflow: hidden;
  transition: all 180ms ease;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.format-card::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(34, 211, 238, 0.1), transparent);
  opacity: 0;
  transition: opacity 180ms ease;
}

.format-card:hover {
  background: rgba(42, 38, 119, 0.7);
  border-color: rgba(34, 211, 238, 0.25);
  box-shadow: 0 0 20px rgba(34, 211, 238, 0.15);
  transform: translateY(-1px);
}

.format-card:hover::before {
  opacity: 1;
}

.format-label {
  font-size: 11px;
  font-weight: 700;
  color: rgba(165, 180, 252, 0.6);
  text-transform: uppercase;
  letter-spacing: 0.1em;
  position: relative;
  z-index: 1;
}

.format-value {
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 13px;
  color: white;
  word-break: break-all;
  position: relative;
  z-index: 1;
  line-height: 1.4;
}

.copy-hint {
  position: absolute;
  bottom: 10px;
  right: 10px;
  font-size: 9px;
  font-weight: 600;
  color: rgba(165, 180, 252, 0.5);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  opacity: 0;
  transition: opacity 180ms ease;
  z-index: 1;
}

.format-card:hover .copy-hint {
  opacity: 1;
}

/* Toast */
.toast {
  position: fixed;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(30, 27, 75, 0.9);
  backdrop-filter: blur(24px);
  border: 1px solid rgba(34, 211, 238, 0.3);
  color: white;
  padding: 12px 24px;
  border-radius: 14px;
  font-size: 14px;
  box-shadow:
    0 12px 32px rgba(0, 0, 0, 0.6),
    0 0 25px rgba(34, 211, 238, 0.2);
  animation: slideUp 300ms ease-out;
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
