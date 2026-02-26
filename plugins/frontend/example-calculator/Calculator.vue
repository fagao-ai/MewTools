<template>
  <div class="calculator">
    <!-- Hero Section -->
    <div class="calc-hero">
      <div class="hero-icon">🧮</div>
      <h2>Calculator</h2>
      <p>Basic arithmetic operations</p>
    </div>

    <!-- Display with cosmic border -->
    <div class="display-wrapper cosmic-border">
      <div class="display">{{ display }}</div>
    </div>

    <!-- Buttons -->
    <div class="buttons">
      <button class="btn btn-clear" @click="clear">C</button>
      <button class="btn btn-operator" @click="appendOperator('/')">/</button>
      <button class="btn btn-operator" @click="appendOperator('*')">×</button>
      <button class="btn btn-operator" @click="backspace">←</button>

      <button class="btn" @click="appendNumber('7')">7</button>
      <button class="btn" @click="appendNumber('8')">8</button>
      <button class="btn" @click="appendNumber('9')">9</button>
      <button class="btn btn-operator" @click="appendOperator('-')">−</button>

      <button class="btn" @click="appendNumber('4')">4</button>
      <button class="btn" @click="appendNumber('5')">5</button>
      <button class="btn" @click="appendNumber('6')">6</button>
      <button class="btn btn-operator" @click="appendOperator('+')">+</button>

      <button class="btn" @click="appendNumber('1')">1</button>
      <button class="btn" @click="appendNumber('2')">2</button>
      <button class="btn" @click="appendNumber('3')">3</button>
      <button class="btn btn-equals" @click="calculate" style="grid-row: span 2">=</button>

      <button class="btn" @click="appendNumber('0')" style="grid-column: span 2">0</button>
      <button class="btn" @click="appendNumber('.')">.</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';

interface Props {
  pluginId: string;
  query?: string;
}

const props = defineProps<Props>();

const display = ref('0');
const currentValue = ref('');
const operator = ref('');
const previousValue = ref('');

// Watch for query changes (e.g., when user types "= 5 + 3")
watch(() => props.query, (newQuery) => {
  if (newQuery && newQuery.startsWith('=')) {
    const expression = newQuery.substring(1).trim();
    if (expression) {
      try {
        currentValue.value = expression;
        calculate();
      } catch (error) {
        console.error('Invalid expression:', error);
      }
    }
  }
}, { immediate: true });

function appendNumber(num: string) {
  if (currentValue.value === '0' && num !== '.') {
    currentValue.value = num;
  } else if (num === '.' && currentValue.value.includes('.')) {
    return;
  } else {
    currentValue.value += num;
  }
  updateDisplay();
}

function appendOperator(op: string) {
  if (currentValue.value) {
    if (previousValue.value && operator.value) {
      calculate();
    }
    previousValue.value = currentValue.value;
    currentValue.value = '';
    operator.value = op;
    updateDisplay();
  }
}

function calculate() {
  if (previousValue.value && operator.value && currentValue.value) {
    const prev = parseFloat(previousValue.value);
    const curr = parseFloat(currentValue.value);
    let result = 0;

    switch (operator.value) {
      case '+':
        result = prev + curr;
        break;
      case '-':
        result = prev - curr;
        break;
      case '*':
        result = prev * curr;
        break;
      case '/':
        result = prev / curr;
        break;
    }

    currentValue.value = result.toString();
    previousValue.value = '';
    operator.value = '';
    updateDisplay();
  }
}

function clear() {
  currentValue.value = '';
  operator.value = '';
  previousValue.value = '';
  display.value = '0';
}

function backspace() {
  if (currentValue.value.length > 0) {
    currentValue.value = currentValue.value.slice(0, -1);
    updateDisplay();
  }
}

function updateDisplay() {
  if (operator.value && !currentValue.value) {
    display.value = `${previousValue.value} ${operator.value}`;
  } else if (currentValue.value) {
    display.value = currentValue.value;
  } else {
    display.value = '0';
  }
}
</script>

<style scoped>
.calculator {
  padding: 16px;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: linear-gradient(135deg, #1e1b4b 0%, #111827 100%);
  box-sizing: border-box;
}

/* Hero Section */
.calc-hero {
  text-align: center;
  padding: 16px 16px 12px;
  margin-bottom: 8px;
}

.hero-icon {
  font-size: 38px;
  margin-bottom: 10px;
  display: inline-block;
  filter: drop-shadow(0 0 20px rgba(34, 211, 238, 0.4));
}

.calc-hero h2 {
  font-size: 20px;
  font-weight: 700;
  color: white;
  margin: 0 0 4px 0;
  letter-spacing: -0.02em;
}

.calc-hero p {
  font-size: 13px;
  color: rgba(165, 180, 252, 0.7);
  margin: 0;
}

/* Display with cosmic border */
.display-wrapper {
  width: 100%;
  position: relative;
  z-index: 1;
  margin-bottom: 16px;
}

.display {
  width: 100%;
  height: 90px;
  background: linear-gradient(135deg, rgba(30, 27, 75, 0.9), rgba(17, 24, 39, 0.95));
  backdrop-filter: blur(24px);
  border-radius: 16px;
  padding: 20px;
  font-size: 36px;
  font-weight: 600;
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: white;
  box-shadow:
    0 0 20px rgba(34, 211, 238, 0.15),
    inset 0 1px 0 rgba(255, 255, 255, 0.05);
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

/* Buttons */
.buttons {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  flex: 1;
}

.btn {
  height: 60px;
  border: none;
  border-radius: 14px;
  font-size: 20px;
  font-weight: 600;
  cursor: pointer;
  background: rgba(30, 27, 75, 0.6);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: white;
  transition: all 180ms ease;
  position: relative;
  overflow: hidden;
}

.btn::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.05), transparent);
  opacity: 0;
  transition: opacity 180ms ease;
}

.btn:hover {
  background: rgba(42, 38, 95, 0.75);
  border-color: rgba(139, 92, 246, 0.25);
  box-shadow: 0 4px 20px rgba(139, 92, 246, 0.2);
}

.btn:hover::before {
  opacity: 1;
}

.btn:active {
  transform: scale(0.96);
}

.btn-operator {
  background: linear-gradient(135deg, #F59E0B, #D97706);
  border-color: transparent;
  box-shadow: 0 0 20px rgba(245, 158, 11, 0.3);
  color: white;
}

.btn-operator::before {
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.15), transparent);
}

.btn-operator:hover {
  background: linear-gradient(135deg, #FBBF24, #F59E0B);
  box-shadow: 0 0 30px rgba(245, 158, 11, 0.5);
  border-color: transparent;
}

.btn-equals {
  background: linear-gradient(135deg, #22C55E, #16A34A);
  border-color: transparent;
  box-shadow: 0 0 20px rgba(34, 197, 94, 0.3);
  color: white;
}

.btn-equals::before {
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.15), transparent);
}

.btn-equals:hover {
  background: linear-gradient(135deg, #4ADE80, #22C55E);
  box-shadow: 0 0 30px rgba(34, 197, 94, 0.5);
  border-color: transparent;
}

.btn-clear {
  background: linear-gradient(135deg, #EF4444, #DC2626);
  border-color: transparent;
  box-shadow: 0 0 20px rgba(239, 68, 68, 0.3);
  color: white;
}

.btn-clear::before {
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.15), transparent);
}

.btn-clear:hover {
  background: linear-gradient(135deg, #F87171, #EF4444);
  box-shadow: 0 0 30px rgba(239, 68, 68, 0.5);
  border-color: transparent;
}
</style>
