import { createRouter, createWebHistory } from 'vue-router'
import { inicioDo, type Perfil, useSessao } from './stores/sessao'

// shortcut: só o mapa e as telas de login existem; as outras páginas do prompt entram aqui quando forem feitas.
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/mapa' },
    { path: '/mapa', name: 'mapa', component: () => import('./views/MapaView.vue') },
    { path: '/login', name: 'login', component: () => import('./views/LoginView.vue') },
    { path: '/cadastro', name: 'cadastro', component: () => import('./views/CadastroView.vue') },
    { path: '/conta', name: 'conta', component: () => import('./views/ContaView.vue'), meta: { perfis: [] } },
    { path: '/admin', name: 'admin', component: () => import('./views/AdminView.vue'), meta: { perfis: ['admin'] } },
    { path: '/equipe', name: 'equipe', component: () => import('./views/EquipeView.vue'), meta: { perfis: ['transportadora'] } },
  ],
})

// Páginas com meta.perfis exigem login (lista vazia = qualquer perfil). O backend confere de novo.
router.beforeEach(async (to) => {
  const perfis = to.meta.perfis as Perfil[] | undefined
  if (!perfis) return
  const u = await useSessao().carregar()
  if (!u) return { path: '/login', query: { volta: to.fullPath } }
  if (perfis.length && !perfis.includes(u.perfil)) return inicioDo(u.perfil)
})
