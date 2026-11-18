import '@flaticon/flaticon-uicons/css/regular/rounded.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import './style.css'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'

createApp(App).use(createPinia()).use(router).mount('#app')
