import { createApp } from 'vue'
import Base64Tool from './Base64Tool.vue'

const app = createApp(Base64Tool)

// Read initial query from URL params (passed by launcher)
const params = new URLSearchParams(window.location.search)
const initialQuery = params.get('query') || ''
app.provide('initialQuery', initialQuery)

app.mount('#app')
