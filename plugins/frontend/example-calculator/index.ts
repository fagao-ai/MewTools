import { createApp } from 'vue'
import Calculator from './Calculator.vue'

const app = createApp(Calculator)

// Read initial query from URL params (passed by launcher)
const params = new URLSearchParams(window.location.search)
const initialQuery = params.get('query') || ''
app.provide('initialQuery', initialQuery)

app.mount('#app')
