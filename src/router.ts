import { createRouter, createWebHistory } from 'vue-router'
import { inicioDo, type Perfil, useSessao } from './stores/sessao'

import PainelLayout from './components/PainelLayout.vue'

// Ícones da navegação lateral (traço 24×24, mesmo estilo da NavSuperior)
const ICONE = {
  fila: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  pedidos: 'M3 17h18l-2 4H5zM6 17V9h12v8M9 9V5h6v4',
  transportadoras: 'M2 7h11v9H2zM13 10h4.5l3.5 3.5V16h-8M6 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01',
  cotas: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  locais: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  cadastros: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 11l2 2 4-4',
}

const PORTO = [
  { to: '/porto/fila', rotulo: 'Fila no mapa', icone: ICONE.fila },
  { to: '/porto/pedidos', rotulo: 'Pedidos e navios', icone: ICONE.pedidos },
  { to: '/porto/transportadoras', rotulo: 'Transportadoras', icone: ICONE.transportadoras },
  { to: '/porto/cotas', rotulo: 'Cotas dos terminais', icone: ICONE.cotas },
  { to: '/porto/locais', rotulo: 'Locais e rotas', icone: ICONE.locais },
  { to: '/porto/cadastros', rotulo: 'Aprovar cadastros', icone: ICONE.cadastros },
]
const TERMINAL = [
  { to: '/terminal/fila', rotulo: 'Fila no mapa', icone: ICONE.fila },
  { to: '/terminal/cotas', rotulo: 'Cotas e imprevistos', icone: ICONE.cotas },
  { to: '/terminal/pedidos', rotulo: 'Pedidos e navios', icone: ICONE.pedidos },
]

const fila = () => import('./views/porto/FilaView.vue')
const pedidos = () => import('./views/porto/PedidosView.vue')
const cotas = () => import('./views/porto/CotasView.vue')

// Porto é do admin; Terminal é do usuário do terminal (o admin também entra, escolhendo o terminal).
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/mapa' },
    { path: '/mapa', name: 'mapa', component: () => import('./views/MapaView.vue') },
    { path: '/login', name: 'login', component: () => import('./views/LoginView.vue') },
    { path: '/cadastro', name: 'cadastro', component: () => import('./views/CadastroView.vue') },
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
      props: { titulo: 'Porto', subtitulo: 'Administração do porto', links: PORTO },
      meta: { perfis: ['admin'] },
      redirect: '/porto/fila',
      children: [
        { path: 'fila', component: fila },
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
      props: { titulo: 'Terminal', subtitulo: 'Operação do terminal', links: TERMINAL, escolherTerminal: true },
      meta: { perfis: ['terminal', 'admin'] },
      redirect: '/terminal/fila',
      children: [
        { path: 'fila', component: fila, props: { soDoTerminal: true } },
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
