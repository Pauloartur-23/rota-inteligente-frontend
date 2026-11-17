import { createRouter, createWebHistory } from 'vue-router'

// `site`: páginas públicas com a nav do site (estilo Apple); o resto é o app, com a barra superior do app.
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'inicio', component: () => import('./views/LandingView.vue'), meta: { site: true } },
    { path: '/mapa', name: 'mapa', component: () => import('./views/MapaView.vue') },
  ],
  scrollBehavior: (to) => (to.hash ? { el: to.hash, behavior: 'smooth' } : { top: 0 }),
})
