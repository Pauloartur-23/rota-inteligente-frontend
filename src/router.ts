import { createRouter, createWebHistory } from 'vue-router'

// shortcut: só a página do mapa existe; as outras 6 páginas do prompt entram aqui quando forem feitas.
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/mapa' },
    { path: '/mapa', name: 'mapa', component: () => import('./views/MapaView.vue') },
  ],
})
