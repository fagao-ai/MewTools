import { createApp } from 'vue'
import HashGenerator from './HashGenerator.vue'

const app = createApp(HashGenerator)

// Read initial query from URL params (passed by launcher)
const params = new URLSearchParams(window.location.search)
const initialQuery = params.get('query') || ''
app.provide('initialQuery', initialQuery)

app.mount('#app')
