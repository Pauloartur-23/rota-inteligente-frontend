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
    { path: '/configuracoes', name: 'configuracoes', component: () => import('./views/ConfiguracoesView.vue'), meta: { perfis: [] } },
    { path: '/admin', name: 'admin', component: () => import('./views/AdminView.vue'), meta: { perfis: ['admin'] } },
    { path: '/equipe', redirect: '/transportadora/motoristas' },
    { path: '/motorista', name: 'motorista', component: () => import('./views/motorista/MinhaViagemView.vue'), meta: { perfis: ['motorista'] } },
    { path: '/motorista/viagens', name: 'motorista-viagens', component: () => import('./views/motorista/ViagensMotoristaView.vue'), meta: { perfis: ['motorista'] } },
    { path: '/motorista/viagens/:id', name: 'motorista-carga', component: () => import('./views/motorista/CargaMotoristaView.vue'), meta: { perfis: ['motorista'] } },
    { path: '/motorista/documentos', name: 'motorista-documentos', component: () => import('./views/motorista/DocumentosView.vue'), meta: { perfis: ['motorista'] } },
    { path: '/motorista/perfil', name: 'motorista-perfil', component: () => import('./views/motorista/PerfilMotoristaView.vue'), meta: { perfis: ['motorista'] } },
    { path: '/operador', name: 'operador', component: () => import('./views/transportadora/PainelOperadorView.vue'), meta: { perfis: ['operador', 'transportadora'] } },
    ...[
      { path: '', name: 'transp-inicio', component: () => import('./views/transportadora/InicioView.vue') },
      { path: 'viagens', name: 'transp-viagens', component: () => import('./views/transportadora/ViagensView.vue') },
      { path: 'motoristas', name: 'transp-motoristas', component: () => import('./views/transportadora/MembrosView.vue'), props: { perfil: 'motorista' } },
      { path: 'operadores', name: 'transp-operadores', component: () => import('./views/transportadora/MembrosView.vue'), props: { perfil: 'operador' } },
      { path: 'pedidos', name: 'transp-pedidos', component: () => import('./views/transportadora/PedidosView.vue') },
      { path: 'pedidos/:id', name: 'transp-pedido', component: () => import('./views/transportadora/PedidoView.vue') },
      { path: 'agenda', name: 'transp-agenda', component: () => import('./views/transportadora/AgendaView.vue') },
      { path: 'avisos', name: 'transp-avisos', component: () => import('./views/transportadora/AvisosView.vue') },
      { path: 'relatorios', name: 'transp-relatorios', component: () => import('./views/transportadora/RelatoriosView.vue') },
      { path: 'transportes', name: 'transp-transportes', component: () => import('./views/transportadora/TransportesView.vue') },
      { path: 'clientes', name: 'transp-clientes', component: () => import('./views/transportadora/ClientesView.vue') },
      { path: 'perfil', name: 'transp-perfil', component: () => import('./views/transportadora/PerfilView.vue') },
    ].map((r) => ({ ...r, path: `/transportadora${r.path && '/' + r.path}`, meta: { perfis: ['transportadora', 'operador'] } })),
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
