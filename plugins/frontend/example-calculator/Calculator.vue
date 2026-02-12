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
  background: transparent;
  border-radius: 16px;
}

.display {
  width: 100%;
  height: 80px;
  background: rgba(10, 10, 10, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  padding: 20px;
  margin-bottom: 16px;
  font-size: 32px;
  font-weight: 600;
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: white;
}

.buttons {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.btn {
  height: 60px;
  border: none;
  border-radius: 16px;
  font-size: 20px;
  font-weight: 600;
  cursor: pointer;
  background: rgba(58, 58, 58, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: white;
  transition: all 200ms;
}

.btn:hover {
  background: rgba(74, 74, 74, 0.85);
  border-color: rgba(255, 255, 255, 0.15);
  transform: scale(1.02);
}

.btn:active {
  transform: scale(0.98);
}

.btn-operator {
  background: linear-gradient(135deg, #FF9500, #FF8000);
  border-color: transparent;
  box-shadow: 0 0 20px rgba(255, 149, 0, 0.3);
}

.btn-operator:hover {
  background: linear-gradient(135deg, #FFAA33, #FF9500);
  box-shadow: 0 0 30px rgba(255, 149, 0, 0.5);
}

.btn-equals {
  background: linear-gradient(135deg, #34C759, #28A745);
  border-color: transparent;
  box-shadow: 0 0 20px rgba(52, 199, 89, 0.3);
}

.btn-equals:hover {
  background: linear-gradient(135deg, #40D761, #34C759);
  box-shadow: 0 0 30px rgba(52, 199, 89, 0.5);
}

.btn-clear {
  background: linear-gradient(135deg, #FF3B30, #FF2D20);
  border-color: transparent;
  box-shadow: 0 0 20px rgba(255, 59, 48, 0.3);
}

.btn-clear:hover {
  background: linear-gradient(135deg, #FF4D42, #FF3B30);
  box-shadow: 0 0 30px rgba(255, 59, 48, 0.5);
}
</style>
