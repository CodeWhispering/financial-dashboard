import { createApp } from 'vue';
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-500.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-700.css';
import './style.css';
import App from './App.vue';
import { createStore } from './store.js';

createApp(App, { store: createStore() }).mount('#app');
