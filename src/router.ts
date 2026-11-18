import { createRouter, createWebHistory } from 'vue-router'

// `site`: páginas públicas com a nav do site (estilo Apple); o resto é o app, com a barra superior do app.
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'inicio', component: () => import('./views/LandingView.vue'), meta: { site: true, titulo: 'Visão geral' } },
    { path: '/problema', name: 'problema', component: () => import('./views/ProblemaView.vue'), meta: { site: true, titulo: 'O problema' } },
    { path: '/como-funciona', name: 'como-funciona', component: () => import('./views/ComoFuncionaView.vue'), meta: { site: true, titulo: 'Como funciona' } },
    { path: '/perfis', name: 'perfis', component: () => import('./views/PerfisView.vue'), meta: { site: true, titulo: 'Para quem' } },
    { path: '/transparencia', name: 'transparencia', component: () => import('./views/TransparenciaView.vue'), meta: { site: true, titulo: 'Transparência' } },
    { path: '/mapa', name: 'mapa', component: () => import('./views/MapaView.vue') },
  ],
  scrollBehavior: (to) => (to.hash ? { el: to.hash, top: 56, behavior: 'smooth' } : { top: 0 }),
})
