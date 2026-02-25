import { createApp } from 'vue'
import JsonFormatter from './JsonFormatter.vue'

const app = createApp(JsonFormatter)

// Read initial query from URL params (passed by launcher)
const params = new URLSearchParams(window.location.search)
const initialQuery = params.get('query') || ''
app.provide('initialQuery', initialQuery)

app.mount('#app')
