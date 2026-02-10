import { createApp } from "vue";
import App from "./App.vue";

// PrimeVue
import PrimeVue from 'primevue/config';
import ConfirmationService from 'primevue/confirmationservice';
import ToastService from 'primevue/toastservice';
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

// Register PrimeVue services
app.use(ConfirmationService);
app.use(ToastService);

app.mount("#app");
