import { createRouter, createWebHistory } from 'vue-router'

// shortcut: só o mapa e a triagem existem; as páginas dos outros perfis entram aqui quando forem feitas.
// shortcut: /triagem é aberta (sem login); com o login da branch feat/login-registro, exigir o perfil "triagem".
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/mapa' },
    { path: '/mapa', name: 'mapa', component: () => import('./views/MapaView.vue') },
    // Conta da triagem: duas páginas e a barra só com as abas dela (meta.conta); ?id= escolhe a triagem até o login
    { path: '/triagem', name: 'triagem', component: () => import('./views/TriagemView.vue'), meta: { conta: 'triagem', secao: 'chegando' } },
    { path: '/triagem/vagas', name: 'triagem-vagas', component: () => import('./views/TriagemView.vue'), meta: { conta: 'triagem', secao: 'vagas' } },
  ],
})
