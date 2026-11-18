import { createRouter, createWebHistory } from 'vue-router'
import { inicioDo, type Perfil, useSessao } from './stores/sessao'

import PainelLayout from './components/PainelLayout.vue'

const fila = () => import('./views/porto/FilaView.vue')
const pedidos = () => import('./views/porto/PedidosView.vue')
const cotas = () => import('./views/porto/CotasView.vue')

// `site`: páginas públicas com a nav do site (estilo Apple); o resto é o app, com a barra superior do app.
// Porto é do admin; Terminal é do usuário do terminal (o admin também entra, escolhendo o terminal).
// Cada conta (meta.conta) tem as próprias abas na barra de cima (NavSuperior: ABAS_DA_CONTA); a 1ª página leva o nome da conta.
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'inicio', component: () => import('./views/LandingView.vue'), meta: { site: true, titulo: 'Visão geral' } },
    { path: '/problema', name: 'problema', component: () => import('./views/ProblemaView.vue'), meta: { site: true, titulo: 'O problema' } },
    { path: '/como-funciona', name: 'como-funciona', component: () => import('./views/ComoFuncionaView.vue'), meta: { site: true, titulo: 'Como funciona' } },
    { path: '/perfis', name: 'perfis', component: () => import('./views/PerfisView.vue'), meta: { site: true, titulo: 'Para quem' } },
    { path: '/transparencia', name: 'transparencia', component: () => import('./views/TransparenciaView.vue'), meta: { site: true, titulo: 'Transparência' } },
    { path: '/mapa', redirect: '/login' }, // o mapa avulso deixou de existir: cada conta tem o seu
    { path: '/login', name: 'login', component: () => import('./views/LoginView.vue'), meta: { semNav: true } },
    { path: '/cadastro', name: 'cadastro', component: () => import('./views/LoginView.vue'), meta: { semNav: true } },
    { path: '/esqueci-senha', name: 'esqueci', component: () => import('./views/LoginView.vue'), meta: { semNav: true } },
    { path: '/conta', name: 'conta', component: () => import('./views/ContaView.vue'), meta: { perfis: [] } },
    { path: '/configuracoes', redirect: '/conta' },
    { path: '/equipe', redirect: '/transportadora/motoristas' },
    { path: '/motorista', name: 'motorista', component: () => import('./views/motorista/MinhaViagemView.vue'), meta: { perfis: ['motorista'] } },
    { path: '/motorista/rota', name: 'motorista-rota', component: () => import('./views/motorista/RotaMotoristaView.vue'), meta: { perfis: ['motorista'] } },
    { path: '/motorista/viagens', name: 'motorista-viagens', component: () => import('./views/motorista/ViagensMotoristaView.vue'), meta: { perfis: ['motorista'] } },
    { path: '/motorista/viagens/:id', name: 'motorista-carga', component: () => import('./views/motorista/CargaMotoristaView.vue'), meta: { perfis: ['motorista'] } },
    { path: '/motorista/documentos', name: 'motorista-documentos', component: () => import('./views/motorista/DocumentosView.vue'), meta: { perfis: ['motorista'] } },
    { path: '/operador', name: 'operador', component: () => import('./views/transportadora/PainelOperadorView.vue'), meta: { perfis: ['operador', 'transportadora'] } },
    ...[
      { path: '', name: 'transp-inicio', component: () => import('./views/transportadora/InicioView.vue') },
      { path: 'viagens', name: 'transp-viagens', component: () => import('./views/transportadora/ViagensView.vue') },
      { path: 'viagens/:id', name: 'transp-viagem', component: () => import('./views/transportadora/ViagemMapaView.vue') },
      { path: 'motoristas', name: 'transp-motoristas', component: () => import('./views/transportadora/MembrosView.vue'), props: { perfil: 'motorista' } },
      { path: 'operadores', name: 'transp-operadores', component: () => import('./views/transportadora/MembrosView.vue'), props: { perfil: 'operador' } },
      { path: 'pedidos', name: 'transp-pedidos', component: () => import('./views/transportadora/PedidosView.vue') },
      { path: 'pedidos/:id', name: 'transp-pedido', component: () => import('./views/transportadora/PedidoView.vue') },
      { path: 'agenda', name: 'transp-agenda', component: () => import('./views/transportadora/AgendaView.vue') },
      { path: 'avisos', name: 'transp-avisos', component: () => import('./views/transportadora/AvisosView.vue') },
      { path: 'transportes', name: 'transp-transportes', component: () => import('./views/transportadora/TransportesView.vue') },
      { path: 'clientes', name: 'transp-clientes', component: () => import('./views/transportadora/ClientesView.vue') },
      { path: 'clientes/:id', name: 'transp-cliente', component: () => import('./views/transportadora/ClienteView.vue') },
    ].map((r) => ({
      ...r,
      path: `/transportadora${r.path && '/' + r.path}`,
      // a página Operadores é só da transportadora; o resto o operador também vê
      meta: { perfis: r.name === 'transp-operadores' ? ['transportadora'] : ['transportadora', 'operador'] },
    })),
    { path: '/admin', redirect: '/porto/cadastros' },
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
        { path: 'validar', component: () => import('./views/terminal/ValidarPedidosView.vue'), meta: { perfis: ['terminal'] } },
        { path: 'agenda', component: () => import('./views/terminal/AgendaTerminalView.vue'), meta: { perfis: ['terminal'] } },
      ],
    },
    // Cliente: acompanha o pedido pelo código (aberto, como um código de rastreio)
    { path: '/cliente', name: 'cliente', component: () => import('./views/ClienteView.vue'), meta: { conta: 'cliente' } },
    // Pedidos do cliente: ele cadastra com o código que já tem e o terminal valida (gera o PED)
    { path: '/cliente/pedidos', name: 'cliente-pedidos', component: () => import('./views/cliente/PedidosClienteView.vue'), meta: { conta: 'cliente', perfis: ['cliente'] } },
    // Conta da triagem: duas páginas e a barra só com as abas dela (meta.conta); ?id= escolhe a triagem (admin)
    { path: '/triagem', name: 'triagem', component: () => import('./views/TriagemView.vue'), meta: { perfis: ['triagem', 'admin'], conta: 'triagem', secao: 'chegando' } },
    { path: '/triagem/pedidos', name: 'triagem-pedidos', component: () => import('./views/triagem/PedidosTriagemView.vue'), meta: { perfis: ['triagem'], conta: 'triagem' } },
    { path: '/triagem/vagas', name: 'triagem-vagas', component: () => import('./views/TriagemView.vue'), meta: { perfis: ['triagem', 'admin'], conta: 'triagem', secao: 'vagas' } },
  ],
  scrollBehavior: (to) => (to.hash ? { el: to.hash, top: 56, behavior: 'smooth' } : { top: 0 }),
})

// Páginas com meta.perfis exigem login (lista vazia = qualquer perfil). O backend confere de novo.
router.beforeEach(async (to) => {
  const perfis = to.meta.perfis as Perfil[] | undefined
  if (!perfis) return
  const u = await useSessao().carregar()
  if (!u) return { path: '/login', query: { volta: to.fullPath } }
  if (perfis.length && !perfis.includes(u.perfil)) return inicioDo(u.perfil)
})
