<script setup lang="ts">
// Barra superior no estilo da Uber: marca, abas com ícone e sublinhado, e à direita atividade + conta.
// Sem login: Mapa e as abas de perfil (placeholders). Logado, as abas viram as páginas do perfil.
import gsap from 'gsap'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { semMovimento } from '../animacoes'
import { useSessao } from '../stores/sessao'

const sessao = useSessao()
sessao.carregar()

const PERFIS = [
  { rotulo: 'Motorista', icone: 'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20a7.5 7.5 0 0 1 15 0' },
  { rotulo: 'Cliente', icone: 'M4 8h16v12H4zM8 8V5h8v3M4 13h16' },
  { rotulo: 'Transportadora', icone: 'M2 7h11v9H2zM13 10h4.5l3.5 3.5V16h-8M6 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01' },
  { rotulo: 'Porto', icone: 'M12 4v16M8 7h8M12 4a2 2 0 1 0 0-.01M5 13a7 7 0 0 0 14 0' },
]

const I = {
  inicio: 'M3 11l9-7 9 7v9h-6v-6H9v6H3z',
  mapa: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  navio: 'M3 15l2 5h14l2-5zM6 15V9h12v6M12 4v5',
  motorista: PERFIS[0].icone,
  operador: 'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20a7.5 7.5 0 0 1 15 0M17 4l3 3',
  caminhao: PERFIS[2].icone,
  agenda: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  pedido: 'M5 3h14v18H5zM9 7h6M9 11h6M9 15h4',
  relatorio: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6',
  cliente: PERFIS[1].icone,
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
    { para: '/transportadora/relatorios', rotulo: 'Relatórios', icone: I.relatorio },
]
const LINKS: Record<string, { para: string; rotulo: string; icone: string }[]> = {
  transportadora: TRANSPORTADORA,
  operador: [{ para: '/operador', rotulo: 'Painel', icone: I.inicio }, ...TRANSPORTADORA.slice(1)],
  motorista: [
    { para: '/motorista', rotulo: 'Hoje', icone: I.inicio },
    { para: '/motorista/viagens', rotulo: 'Viagens', icone: I.caminhao },
    { para: '/motorista/documentos', rotulo: 'Documentos', icone: I.pedido },
    { para: '/mapa', rotulo: 'Mapa', icone: I.mapa },
  ],
}
const links = computed(() => LINKS[sessao.usuario?.perfil ?? ''] ?? null)

// Menu da bolinha de usuário: Perfil, Configurações e Sair
const menuAberto = ref(false)
const conta = ref<HTMLElement>()
const PERFIL: Record<string, string> = { transportadora: '/transportadora/perfil', operador: '/transportadora/perfil', motorista: '/motorista/perfil' }
const linkPerfil = computed(() => PERFIL[sessao.usuario?.perfil ?? ''] ?? '/conta')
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
      <template v-else>
        <RouterLink to="/mapa" class="aba" active-class="ativa">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="I.mapa" /></svg>
          Mapa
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
          class="flex items-center gap-2 text-tinta"
          aria-haspopup="menu"
          :aria-expanded="menuAberto"
          :aria-label="`Menu da conta (${sessao.usuario.nome})`"
          @click="menuAberto = !menuAberto"
        >
          <span class="grid size-10 place-items-center rounded-full bg-tinta text-white">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" class="fill-none stroke-current stroke-[1.8]">
              <path d="M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM5 20a7 7 0 0 1 14 0" stroke-linecap="round" />
            </svg>
          </span>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" :class="menuAberto ? 'rotate-180' : ''">
            <path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          </svg>
        </button>
        <div v-if="menuAberto" role="menu" class="cartao-flutuante absolute top-12 right-0 z-30 w-56 overflow-hidden py-1">
          <p class="truncate border-b border-borda px-4 py-2 text-[13px] text-tinta-2">{{ sessao.usuario.nome }}</p>
          <RouterLink role="menuitem" :to="linkPerfil" class="item-menu">Perfil</RouterLink>
          <RouterLink role="menuitem" to="/configuracoes" class="item-menu">Configurações</RouterLink>
          <button role="menuitem" type="button" class="item-menu w-full border-t border-borda text-left" @click="sair">Sair</button>
        </div>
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
.item-menu {
  display: block;
  padding: 10px 16px;
  font-size: 15px;
}
.item-menu:hover,
.item-menu:focus-visible {
  background: var(--color-fundo-2);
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
