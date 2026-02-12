import { createApp } from "vue";
import App from "./App.vue";

// Tailwind CSS (must be imported first)
import './assets/styles/tailwind.css';

// PrimeVue
import PrimeVue from 'primevue/config';
import ConfirmationService from 'primevue/confirmationservice';
import ToastService from 'primevue/toastservice';
import { definePreset } from '@primevue/themes';
import Aura from '@primevue/themes/aura';
import 'primeicons/primeicons.css';

const app = createApp(App);

// Define custom MewTools preset based on Aura
const MewToolsPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '{purple.50}',
      100: '{purple.100}',
      200: '{purple.200}',
      300: '{purple.300}',
      400: '{purple.400}',
      500: '{purple.500}',
      600: '{purple.600}',
      700: '{purple.700}',
      800: '{purple.800}',
      900: '{purple.900}',
      950: '{purple.950}'
    },
    colorScheme: {
      dark: {
        primary: {
          color: '#8B5CF6',
          inverseColor: '#ffffff',
          hoverColor: '#A78BFA',
          activeColor: '#7C3AED'
        },
        surface: {
          0: '#0F0A1A',
          50: '#1A1025',
          100: '#221830',
          200: '#2A2038',
          300: '#342840',
          400: '#3E3250',
          500: '#707070',
          600: '#A0A0A0',
          700: '#C0C0C0',
          800: '#E0E0E0',
          900: '#F0F0F0',
          950: '#F8F8F8'
        }
      }
    }
  }
});

// Configure PrimeVue with custom theme and Pass Through options
app.use(PrimeVue, {
  theme: {
    preset: MewToolsPreset,
    options: {
      prefix: 'p',
      darkModeSelector: '.dark',
      cssLayer: false
    }
  },
  pt: {
    dialog: {
      root: { class: 'backdrop-blur-xl' },
      mask: { class: 'backdrop-blur-sm bg-black/50' }
    },
    toast: {
      root: { class: 'glass-bg-elevated backdrop-blur-xl !border-0' },
      container: { class: '!border-0' },
      content: { class: '!border-0' },
      message: { class: '!border-0' }
    },
    datatable: {
      root: { class: 'glass-bg glass-border' },
      header: { class: 'glass-bg-elevated border-b border-white/10' }
    }
  }
});

// Register PrimeVue services
app.use(ConfirmationService);
app.use(ToastService);

app.mount("#app");
