import { createApp } from "vue";
import App from "./App.vue";

// PrimeVue
import PrimeVue from 'primevue/config';
import Aura from '@primevue/themes/aura';
import 'primeicons/primeicons.css';

const app = createApp(App);

// Configure PrimeVue with Aura theme
app.use(PrimeVue, {
  theme: {
    preset: Aura,
    options: {
      prefix: 'p',
      darkModeSelector: 'class', // Enable dark mode via class toggle
      cssLayer: false
    }
  }
});

app.mount("#app");
