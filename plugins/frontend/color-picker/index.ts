import { createApp } from 'vue'
import ColorPicker from './ColorPicker.vue'

const app = createApp(ColorPicker)

// Read initial query from URL params (passed by launcher)
const params = new URLSearchParams(window.location.search)
const initialQuery = params.get('query') || ''
app.provide('initialQuery', initialQuery)

app.mount('#app')
