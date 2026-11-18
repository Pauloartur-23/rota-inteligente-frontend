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
import Icone from './Icone.vue'

const sessao = useSessao()
sessao.carregar()

const PERFIS = [
  { rotulo: 'Motorista', icone: 'user' },
  { rotulo: 'Transportadora', icone: 'truck-side' },
]
const ABAS_DA_CONTA: Record<string, { to: string; rotulo: string; icone: string }[]> = {
  triagem: [
    { to: '/triagem', rotulo: 'Triagem', icone: 'list-check' },
    { to: '/triagem/vagas', rotulo: 'Vagas', icone: 'parking' },
    { to: '/triagem/pedidos', rotulo: 'Pedidos', icone: 'file-invoice' },
  ],
  porto: [
    { to: '/porto', rotulo: 'Porto', icone: 'anchor' },
    { to: '/porto/pedidos', rotulo: 'Pedidos e navios', icone: 'ship' },
    { to: '/porto/transportadoras', rotulo: 'Transportadoras', icone: 'truck-side' },
    { to: '/porto/cotas', rotulo: 'Cotas dos terminais', icone: 'chart-histogram' },
    { to: '/porto/locais', rotulo: 'Locais e rotas', icone: 'marker' },
    { to: '/porto/cadastros', rotulo: 'Aprovar cadastros', icone: 'user-check' },
  ],
  terminal: [
    { to: '/terminal', rotulo: 'Terminal', icone: 'warehouse-alt' },
    { to: '/terminal/cotas', rotulo: 'Cotas e imprevistos', icone: 'chart-histogram' },
    { to: '/terminal/pedidos', rotulo: 'Pedidos e navios', icone: 'ship' },
    { to: '/terminal/validar', rotulo: 'Validar pedidos', icone: 'check-circle' },
    { to: '/terminal/agenda', rotulo: 'Agenda', icone: 'calendar' },
  ],
  cliente: [
    { to: '/cliente', rotulo: 'Cliente', icone: 'briefcase' },
    { to: '/cliente/pedidos', rotulo: 'Meus pedidos', icone: 'file-invoice' },
  ],
}
const AREAS = [
  { to: '/porto', rotulo: 'Porto', icone: 'anchor' },
  { to: '/terminal', rotulo: 'Terminal', icone: 'warehouse-alt' },
  { to: '/triagem', rotulo: 'Triagem', icone: 'list-check' },
  { to: '/cliente', rotulo: 'Cliente', icone: 'briefcase' },
]

const I = {
  inicio: 'home',
  mapa: 'map',
  navio: 'ship-side',
  motorista: 'user',
  operador: 'user-gear',
  caminhao: 'truck-side',
  agenda: 'calendar',
  pedido: 'file-invoice',
  cliente: 'briefcase',
}
const TRANSPORTADORA = [
    { para: '/transportadora', rotulo: 'Início', icone: I.inicio },
    { para: '/transportadora/pedidos', rotulo: 'Pedidos', icone: I.pedido },
    { para: '/transportadora/viagens', rotulo: 'Importações e exportações', icone: I.navio },
    { para: '/transportadora/agenda', rotulo: 'Agenda', icone: I.agenda },
    { para: '/transportadora/transportes', rotulo: 'Transportes', icone: I.caminhao },
    { para: '/transportadora/clientes', rotulo: 'Clientes', icone: I.cliente },
    { para: '/transportadora/motoristas', rotulo: 'Motoristas', icone: I.motorista },
    { para: '/transportadora/operadores', rotulo: 'Operadores', icone: I.operador },
]
const LINKS: Record<string, { para: string; rotulo: string; icone: string }[]> = {
  transportadora: TRANSPORTADORA,
  // operador: sem Operadores
  operador: [{ para: '/operador', rotulo: 'Painel', icone: I.inicio }, ...TRANSPORTADORA.slice(1).filter((l) => l.para !== '/transportadora/operadores')],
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
    <RouterLink to="/" class="flex h-9 shrink-0 items-center" aria-label="Porto, início do site">
      <img src="/logo.png" alt="" class="h-8 w-8 object-contain" />
    </RouterLink>

    <nav
      ref="abas"
      class="relative order-last -mx-4 flex h-12 w-[calc(100%+2rem)] min-w-0 items-stretch gap-2 overflow-x-auto border-t border-borda px-2 md:order-none md:mx-0 md:h-16 md:w-auto md:border-0 md:px-0"
      aria-label="Navegação principal"
    >
      <template v-if="links">
        <RouterLink v-for="l in links" :key="l.para" :to="l.para" class="aba" exact-active-class="ativa">
          <Icone :nome="l.icone" />
          {{ l.rotulo }}
        </RouterLink>
      </template>
      <template v-else-if="ABAS_DA_CONTA[rota.meta.conta as string]">
        <RouterLink v-for="a in ABAS_DA_CONTA[rota.meta.conta as string]" :key="a.to" :to="a.to" class="aba" exact-active-class="ativa">
          <Icone :nome="a.icone" />
          {{ a.rotulo }}
        </RouterLink>
      </template>
      <template v-else>
        <RouterLink v-for="a in AREAS" :key="a.to" :to="a.to" class="aba" active-class="ativa">
          <Icone :nome="a.icone" />
          {{ a.rotulo }}
        </RouterLink>
        <span v-for="p in PERFIS" :key="p.rotulo" class="aba text-tinta-3" aria-disabled="true" :title="`${p.rotulo}: em breve`">
          <Icone :nome="p.icone" />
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
        <Icone nome="bell" />
        <span class="hidden sm:inline" aria-hidden="true">Avisos</span>
      </RouterLink>
      <span v-else-if="!sessao.usuario" class="hidden h-10 items-center gap-2 rounded-full bg-fundo-2 px-4 text-[15px] font-medium text-tinta-3 sm:inline-flex" title="Atividade: em breve">
        <Icone nome="clipboard-list" />
        Atividade
      </span>
      <RouterLink v-if="!sessao.usuario" to="/login" class="flex items-center gap-2 text-tinta" aria-label="Entrar" title="Entrar">
        <span class="grid size-10 place-items-center rounded-full bg-tinta text-white">
          <Icone nome="user" class="text-[18px]" />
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
          <Icone nome="angle-small-down" class="seta text-[16px]" :class="{ virada: menuAberto }" />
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
              <Icone nome="settings" />
              Configurações
            </RouterLink>
            <div class="divisor" role="separator" />
            <button role="menuitem" type="button" class="item-menu" @click="sair">
              <Icone nome="sign-out-alt" />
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
.item-menu i {
  font-size: 20px;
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
.aba i {
  font-size: 18px;
}
</style>
