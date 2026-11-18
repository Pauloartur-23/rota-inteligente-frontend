<script setup lang="ts">
// Barra superior no estilo da Uber: marca, abas com ícone e sublinhado, e à direita atividade + conta.
// Logado como transportadora, operador ou motorista, as abas viram as páginas do perfil.
// Nas páginas de uma conta (meta.conta: triagem, cliente) a barra mostra só as abas dela (ABAS_DA_CONTA); senão Mapa e as áreas.
// Mapa, Porto, Terminal, Triagem e Cliente existem; as outras abas de perfil são placeholders. O ícone da conta leva ao login ou à conta.
// Nas páginas de uma conta (meta.conta: porto, terminal, triagem, cliente) a barra mostra só as abas dela (ABAS_DA_CONTA).
import gsap from 'gsap'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { semMovimento } from '../animacoes'
import { useSessao } from '../stores/sessao'

const sessao = useSessao()
sessao.carregar()

const PERFIS = [
  { rotulo: 'Motorista', icone: 'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20a7.5 7.5 0 0 1 15 0' },
  { rotulo: 'Transportadora', icone: 'M2 7h11v9H2zM13 10h4.5l3.5 3.5V16h-8M6 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01' },
]
const ABAS_DA_CONTA: Record<string, { to: string; rotulo: string; icone: string }[]> = {
  triagem: [
    { to: '/triagem', rotulo: 'Triagem', icone: 'M4 6h16M4 12h10M4 18h6M17 14l2 2 3-4' },
    { to: '/triagem/vagas', rotulo: 'Vagas', icone: 'M3 5h8v14H3zM13 5h8v14h-8' },
    { to: '/triagem/pedidos', rotulo: 'Pedidos', icone: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5' },
  ],
  porto: [
    { to: '/porto', rotulo: 'Porto', icone: 'M12 4v16M8 7h8M12 4a2 2 0 1 0 0-.01M5 13a7 7 0 0 0 14 0' },
    { to: '/porto/pedidos', rotulo: 'Pedidos e navios', icone: 'M3 17h18l-2 4H5zM6 17V9h12v8M9 9V5h6v4' },
    { to: '/porto/transportadoras', rotulo: 'Transportadoras', icone: 'M2 7h11v9H2zM13 10h4.5l3.5 3.5V16h-8M6 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01' },
    { to: '/porto/cotas', rotulo: 'Cotas dos terminais', icone: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
    { to: '/porto/locais', rotulo: 'Locais e rotas', icone: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z' },
    { to: '/porto/cadastros', rotulo: 'Aprovar cadastros', icone: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 11l2 2 4-4' },
  ],
  terminal: [
    { to: '/terminal', rotulo: 'Terminal', icone: 'M4 20V9l8-5 8 5v11M9 20v-6h6v6M2 20h20' },
    { to: '/terminal/cotas', rotulo: 'Cotas e imprevistos', icone: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
    { to: '/terminal/pedidos', rotulo: 'Pedidos e navios', icone: 'M3 17h18l-2 4H5zM6 17V9h12v8M9 9V5h6v4' },
    { to: '/terminal/validar', rotulo: 'Validar pedidos', icone: 'M9 12l2 2 4-4M4 4h16v16H4z' },
    { to: '/terminal/agenda', rotulo: 'Agenda', icone: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4' },
  ],
  cliente: [
    { to: '/cliente', rotulo: 'Cliente', icone: 'M4 8h16v12H4zM8 8V5h8v3M4 13h16' },
    { to: '/cliente/pedidos', rotulo: 'Meus pedidos', icone: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5' },
  ],
}
const AREAS = [
  { to: '/porto', rotulo: 'Porto', icone: 'M12 4v16M8 7h8M12 4a2 2 0 1 0 0-.01M5 13a7 7 0 0 0 14 0' },
  { to: '/terminal', rotulo: 'Terminal', icone: 'M4 20V9l8-5 8 5v11M9 20v-6h6v6M2 20h20' },
  { to: '/triagem', rotulo: 'Triagem', icone: 'M4 6h16M4 12h10M4 18h6M17 14l2 2 3-4' },
  { to: '/cliente', rotulo: 'Cliente', icone: 'M4 8h16v12H4zM8 8V5h8v3M4 13h16' },
]

const I = {
  inicio: 'M3 11l9-7 9 7v9h-6v-6H9v6H3z',
  mapa: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  navio: 'M3 15l2 5h14l2-5zM6 15V9h12v6M12 4v5',
  motorista: 'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20a7.5 7.5 0 0 1 15 0',
  operador: 'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20a7.5 7.5 0 0 1 15 0M17 4l3 3',
  caminhao: 'M2 7h11v9H2zM13 10h4.5l3.5 3.5V16h-8M6 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01',
  agenda: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  pedido: 'M5 3h14v18H5zM9 7h6M9 11h6M9 15h4',
  cliente: 'M4 8h16v12H4zM8 8V5h8v3M4 13h16',
}
const TRANSPORTADORA = [
    { para: '/transportadora', rotulo: 'Início', icone: I.inicio },
    { para: '/transportadora/pedidos', rotulo: 'Pedidos', icone: I.pedido },
    { para: '/transportadora/viagens', rotulo: 'Importações e exportações', icone: I.navio },
    { para: '/transportadora/agenda', rotulo: 'Agenda', icone: I.agenda },
    { para: '/mapa', rotulo: 'Mapa', icone: I.mapa },
    { para: '/transportadora/transportes', rotulo: 'Transportes', icone: I.caminhao },
    { para: '/transportadora/clientes', rotulo: 'Clientes', icone: I.cliente },
    { para: '/transportadora/motoristas', rotulo: 'Motoristas', icone: I.motorista },
    { para: '/transportadora/operadores', rotulo: 'Operadores', icone: I.operador },
]
const LINKS: Record<string, { para: string; rotulo: string; icone: string }[]> = {
  transportadora: TRANSPORTADORA,
  // operador: sem Mapa e sem Operadores
  operador: [{ para: '/operador', rotulo: 'Painel', icone: I.inicio }, ...TRANSPORTADORA.slice(1).filter((l) => l.para !== '/mapa' && l.para !== '/transportadora/operadores')],
  motorista: [
    { para: '/motorista', rotulo: 'Hoje', icone: I.inicio },
    { para: '/motorista/rota', rotulo: 'Rota', icone: I.mapa },
    { para: '/motorista/viagens', rotulo: 'Viagens', icone: I.caminhao },
    { para: '/motorista/documentos', rotulo: 'Documentos', icone: I.pedido },
  ],
}
const links = computed(() => LINKS[sessao.usuario?.perfil ?? ''] ?? null)

// Menu da bolinha de usuário: Perfil, Configurações e Sair
const menuAberto = ref(false)
const conta = ref<HTMLElement>()
const iniciais = computed(() =>
  (sessao.usuario?.nome ?? '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join(''),
)
const ROTULO_PERFIL: Record<string, string> = {
  admin: 'Porto (admin)',
  cliente: 'Cliente',
  transportadora: 'Transportadora',
  terminal: 'Terminal',
  triagem: 'Pátio de triagem',
  operador: 'Operador',
  motorista: 'Motorista',
}
const comAvisos = computed(() => sessao.usuario?.perfil === 'transportadora' || sessao.usuario?.perfil === 'operador')
const router = useRouter()
async function sair() {
  menuAberto.value = false
  await sessao.sair()
  router.push('/login')
}
function fora(e: Event) {
  if (menuAberto.value && !conta.value?.contains(e.target as Node)) menuAberto.value = false
}
onMounted(() => document.addEventListener('pointerdown', fora))
onUnmounted(() => document.removeEventListener('pointerdown', fora))

const abas = ref<HTMLElement>()
const traco = ref<HTMLElement>()

// O sublinhado fica na aba ativa e só desliza quando a aba muda de verdade (clique que troca a página)
function moverPara(aba: HTMLElement | null | undefined, instantaneo = false) {
  if (!traco.value) return
  const props = aba ? { x: aba.offsetLeft, width: aba.offsetWidth } : { width: 0 }
  aba?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) // no celular a aba ativa pode estar fora da faixa
  if (instantaneo || semMovimento()) gsap.set(traco.value, props)
  else gsap.to(traco.value, { ...props, duration: 0.45, ease: 'power4.out', overwrite: 'auto' })
}
const ativa = () => abas.value?.querySelector<HTMLElement>('.aba.ativa')
const rota = useRoute()
watch(
  () => [rota.path, links.value],
  async () => {
    menuAberto.value = false
    await nextTick()
    moverPara(ativa())
  },
)

onMounted(async () => {
  await nextTick()
  moverPara(ativa(), true)
})
</script>

<template>
  <!-- No celular as abas descem para uma segunda linha que rola na horizontal -->
  <header class="relative z-20 flex shrink-0 flex-wrap items-center gap-x-10 border-b border-borda bg-fundo px-4">
    <!-- placeholder da marca -->
    <span class="grid h-9 w-[104px] shrink-0 place-items-center rounded-lg border border-dashed border-borda text-[12px] font-medium text-tinta-3">Logo</span>

    <nav
      ref="abas"
      class="relative order-last -mx-4 flex h-12 w-[calc(100%+2rem)] min-w-0 items-stretch gap-2 overflow-x-auto border-t border-borda px-2 md:order-none md:mx-0 md:h-16 md:w-auto md:border-0 md:px-0"
      aria-label="Navegação principal"
    >
      <template v-if="links">
        <RouterLink v-for="l in links" :key="l.para" :to="l.para" class="aba" exact-active-class="ativa">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="l.icone" /></svg>
          {{ l.rotulo }}
        </RouterLink>
      </template>
      <template v-else-if="ABAS_DA_CONTA[rota.meta.conta as string]">
        <RouterLink v-for="a in ABAS_DA_CONTA[rota.meta.conta as string]" :key="a.to" :to="a.to" class="aba" exact-active-class="ativa">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="a.icone" /></svg>
          {{ a.rotulo }}
        </RouterLink>
      </template>
      <template v-else>
        <RouterLink to="/mapa" class="aba" active-class="ativa">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="I.mapa" /></svg>
          Mapa
        </RouterLink>
        <RouterLink v-for="a in AREAS" :key="a.to" :to="a.to" class="aba" active-class="ativa">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="a.icone" /></svg>
          {{ a.rotulo }}
        </RouterLink>
        <span v-for="p in PERFIS" :key="p.rotulo" class="aba text-tinta-3" aria-disabled="true" :title="`${p.rotulo}: em breve`">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="p.icone" /></svg>
          {{ p.rotulo }}
        </span>
      </template>
      <span ref="traco" class="pointer-events-none absolute bottom-0 left-0 h-[3px] w-0 bg-tinta" aria-hidden="true" />
    </nav>

    <div class="ml-auto flex h-16 items-center gap-3">
      <RouterLink
        v-if="comAvisos"
        to="/transportadora/avisos"
        aria-label="Avisos"
        class="inline-flex h-10 items-center gap-2 rounded-full bg-fundo-2 px-4 text-[15px] font-medium text-tinta transition-colors hover:bg-fundo-3"
        active-class="!bg-tinta !text-white"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" class="fill-none stroke-current stroke-[1.8]">
          <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span class="hidden sm:inline" aria-hidden="true">Avisos</span>
      </RouterLink>
      <span v-else-if="!sessao.usuario" class="hidden h-10 items-center gap-2 rounded-full bg-fundo-2 px-4 text-[15px] font-medium text-tinta-3 sm:inline-flex" title="Atividade: em breve">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" class="fill-none stroke-current stroke-[1.8]">
          <path d="M6 3h12v18l-6-3-6 3zM9 8h6M9 12h6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        Atividade
      </span>
      <RouterLink v-if="!sessao.usuario" to="/login" class="flex items-center gap-2 text-tinta" aria-label="Entrar" title="Entrar">
        <span class="grid size-10 place-items-center rounded-full bg-tinta text-white">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" class="fill-none stroke-current stroke-[1.8]">
            <path d="M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM5 20a7 7 0 0 1 14 0" stroke-linecap="round" />
          </svg>
        </span>
      </RouterLink>
      <div v-else ref="conta" class="relative" @keydown.esc="menuAberto = false">
        <button
          type="button"
          class="conta-botao"
          aria-haspopup="menu"
          :aria-expanded="menuAberto"
          :aria-label="`Menu da conta (${sessao.usuario.nome})`"
          @click="menuAberto = !menuAberto"
        >
          <img v-if="sessao.usuario.foto" :src="sessao.usuario.foto" alt="" class="avatar foto-avatar" />
          <span v-else class="avatar">{{ iniciais }}</span>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" class="seta" :class="{ virada: menuAberto }">
            <path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          </svg>
        </button>
        <Transition name="menu">
          <div v-if="menuAberto" role="menu" class="menu-conta">
            <div class="topo-menu">
              <img v-if="sessao.usuario.foto" :src="sessao.usuario.foto" alt="" class="avatar grande foto-avatar" />
              <span v-else class="avatar grande" aria-hidden="true">{{ iniciais }}</span>
              <div class="quem">
                <strong>{{ sessao.usuario.nome }}</strong>
                <span>{{ ROTULO_PERFIL[sessao.usuario.perfil] ?? sessao.usuario.perfil }}<template v-if="sessao.usuario.organizacao && sessao.usuario.organizacao.nome !== sessao.usuario.nome"> · {{ sessao.usuario.organizacao.nome }}</template></span>
              </div>
            </div>
            <RouterLink role="menuitem" to="/conta" class="item-menu">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" /></svg>
              Configurações
            </RouterLink>
            <div class="divisor" role="separator" />
            <button role="menuitem" type="button" class="item-menu" @click="sair">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" /></svg>
              Sair
            </button>
          </div>
        </Transition>
      </div>
    </div>
  </header>
</template>

<style scoped>
.aba {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  font-size: 15px;
  font-weight: 500;
  white-space: nowrap;
}
a.aba {
  color: #000;
}
/* a faixa de abas rola com o dedo; a barra de rolagem cinza só atrapalhava o sublinhado */
nav {
  scrollbar-width: none;
}
nav::-webkit-scrollbar {
  display: none;
}
.conta-botao {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px 3px 3px;
  border-radius: 999px;
  color: var(--color-tinta);
  transition: background-color 0.15s;
}
.conta-botao:hover,
.conta-botao[aria-expanded='true'] {
  background: var(--color-fundo-2);
}
.avatar {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: linear-gradient(180deg, #2b2b2b 0%, #0d0d0d 100%);
  color: #fff;
  font-size: 14px;
  font-weight: 700;
}
.foto-avatar {
  object-fit: cover;
}
.avatar.grande {
  width: 48px;
  height: 48px;
  font-size: 17px;
}
.seta {
  transition: transform 0.2s ease;
}
.seta.virada {
  transform: rotate(180deg);
}
.menu-conta {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 30;
  width: 280px;
  padding: 8px;
  border: 1px solid var(--color-borda);
  border-radius: 20px;
  background: var(--color-fundo);
  box-shadow: 0 16px 40px rgb(0 0 0 / 0.14);
  transform-origin: top right;
}
.topo-menu {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 6px;
  padding: 12px;
  border-radius: 14px;
  background: var(--color-fundo-2);
}
.quem {
  display: grid;
  min-width: 0;
  line-height: 1.3;
}
.quem strong,
.quem span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.quem span {
  color: var(--color-tinta-2);
  font-size: 13px;
}
.item-menu {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 11px 12px;
  border-radius: 12px;
  color: var(--color-tinta);
  font-size: 15px;
  font-weight: 500;
  text-align: left;
  transition: background-color 0.15s;
}
.item-menu svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.item-menu:hover,
.item-menu:focus-visible {
  background: var(--color-fundo-2);
  outline: none;
}
.divisor {
  height: 1px;
  margin: 6px 8px;
  background: var(--color-borda);
}
.menu-enter-active,
.menu-leave-active {
  transition: opacity 0.15s ease, transform 0.15s ease;
}
.menu-enter-from,
.menu-leave-to {
  opacity: 0;
  transform: scale(0.96) translateY(-4px);
}
.aba svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
