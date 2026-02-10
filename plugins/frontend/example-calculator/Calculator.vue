<template>
  <div class="calculator">
    <div class="display">{{ display }}</div>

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
  background: var(--bg-color, #ffffff);
  border-radius: 8px;
}

.display {
  width: 100%;
  height: 80px;
  background: var(--display-bg, #f5f5f5);
  border-radius: 8px;
  padding: 20px;
  margin-bottom: 16px;
  font-size: 32px;
  font-weight: 600;
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-primary, #000);
}

.buttons {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.btn {
  height: 60px;
  border: none;
  border-radius: 8px;
  font-size: 20px;
  font-weight: 600;
  cursor: pointer;
  background: var(--btn-bg, #e0e0e0);
  color: var(--text-primary, #000);
  transition: all 0.2s;
}

.btn:hover {
  background: var(--btn-hover, #d0d0d0);
  transform: scale(1.02);
}

.btn:active {
  transform: scale(0.98);
}

.btn-operator {
  background: var(--operator-bg, #ff9500);
  color: white;
}

.btn-operator:hover {
  background: var(--operator-hover, #ff8000);
}

.btn-equals {
  background: var(--equals-bg, #34c759);
  color: white;
}

.btn-equals:hover {
  background: var(--equals-hover, #28a745);
}

.btn-clear {
  background: var(--clear-bg, #ff3b30);
  color: white;
}

.btn-clear:hover {
  background: var(--clear-hover, #ff2d20);
}

/* Dark mode */
@media (prefers-color-scheme: dark) {
  .calculator {
    --bg-color: #2a2a2a;
    --display-bg: #1a1a1a;
    --text-primary: #ffffff;
    --btn-bg: #3a3a3a;
    --btn-hover: #4a4a4a;
    --operator-bg: #ff9500;
    --operator-hover: #ff8000;
    --equals-bg: #34c759;
    --equals-hover: #28a745;
    --clear-bg: #ff3b30;
    --clear-hover: #ff2d20;
  }
}
</style>
