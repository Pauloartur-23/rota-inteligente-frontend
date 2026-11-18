import { createRouter, createWebHistory } from 'vue-router'
import { inicioDo, type Perfil, useSessao } from './stores/sessao'

import PainelLayout from './components/PainelLayout.vue'

const fila = () => import('./views/porto/FilaView.vue')
const pedidos = () => import('./views/porto/PedidosView.vue')
const cotas = () => import('./views/porto/CotasView.vue')

// Porto é do admin; Terminal é do usuário do terminal (o admin também entra, escolhendo o terminal).
// Cada conta (meta.conta) tem as próprias abas na barra de cima (NavSuperior: ABAS_DA_CONTA); a 1ª página leva o nome da conta.
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/mapa' },
    { path: '/mapa', name: 'mapa', component: () => import('./views/MapaView.vue') },
    { path: '/login', name: 'login', component: () => import('./views/LoginView.vue') },
    { path: '/cadastro', name: 'cadastro', component: () => import('./views/CadastroView.vue') },
    { path: '/conta', name: 'conta', component: () => import('./views/ContaView.vue'), meta: { perfis: [] } },
    { path: '/admin', redirect: '/porto/cadastros' },
    { path: '/equipe', name: 'equipe', component: () => import('./views/EquipeView.vue'), meta: { perfis: ['transportadora'] } },
    {
      path: '/porto',
      component: PainelLayout,
      meta: { perfis: ['admin'], conta: 'porto' },
      children: [
        { path: '', name: 'porto', component: fila },
        { path: 'fila', redirect: '/porto' },
        { path: 'pedidos', component: pedidos },
        { path: 'transportadoras', component: () => import('./views/porto/TransportadorasView.vue') },
        { path: 'cotas', component: cotas, props: { modo: 'porto' } },
        { path: 'locais', component: () => import('./views/porto/LocaisView.vue') },
        { path: 'cadastros', name: 'admin', component: () => import('./views/AdminView.vue') },
      ],
    },
    {
      path: '/terminal',
      component: PainelLayout,
      meta: { perfis: ['terminal', 'admin'], conta: 'terminal' },
      children: [
        { path: '', name: 'terminal', component: fila, props: { soDoTerminal: true } },
        { path: 'fila', redirect: '/terminal' },
        { path: 'cotas', component: cotas, props: { modo: 'terminal' } },
        { path: 'pedidos', component: pedidos, props: { soDoTerminal: true } },
      ],
    },
    // Cliente: acompanha o pedido pelo código (aberto, como um código de rastreio)
    { path: '/cliente', name: 'cliente', component: () => import('./views/ClienteView.vue'), meta: { conta: 'cliente' } },
    // Conta da triagem: duas páginas e a barra só com as abas dela (meta.conta); ?id= escolhe a triagem (admin)
    { path: '/triagem', name: 'triagem', component: () => import('./views/TriagemView.vue'), meta: { perfis: ['triagem', 'admin'], conta: 'triagem', secao: 'chegando' } },
    { path: '/triagem/vagas', name: 'triagem-vagas', component: () => import('./views/TriagemView.vue'), meta: { perfis: ['triagem', 'admin'], conta: 'triagem', secao: 'vagas' } },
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
