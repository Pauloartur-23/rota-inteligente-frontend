<script setup lang="ts">
// Barra superior no estilo da Uber: marca, abas com ícone e sublinhado, e à direita atividade + conta.
// Mapa, Porto, Terminal, Triagem e Cliente existem; as outras abas de perfil são placeholders. O ícone da conta leva ao login ou à conta.
// Nas páginas de uma conta (meta.conta: porto, terminal, triagem, cliente) a barra mostra só as abas dela (ABAS_DA_CONTA).
import gsap from 'gsap'
import { nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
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
  ],
  cliente: [{ to: '/cliente', rotulo: 'Cliente', icone: 'M4 8h16v12H4zM8 8V5h8v3M4 13h16' }],
}
const AREAS = [
  { to: '/porto', rotulo: 'Porto', icone: 'M12 4v16M8 7h8M12 4a2 2 0 1 0 0-.01M5 13a7 7 0 0 0 14 0' },
  { to: '/terminal', rotulo: 'Terminal', icone: 'M4 20V9l8-5 8 5v11M9 20v-6h6v6M2 20h20' },
  { to: '/triagem', rotulo: 'Triagem', icone: 'M4 6h16M4 12h10M4 18h6M17 14l2 2 3-4' },
  { to: '/cliente', rotulo: 'Cliente', icone: 'M4 8h16v12H4zM8 8V5h8v3M4 13h16' },
]

const abas = ref<HTMLElement>()
const traco = ref<HTMLElement>()

// O sublinhado fica na aba ativa e só desliza quando a aba muda de verdade (clique que troca a página)
function moverPara(aba: HTMLElement | null | undefined, instantaneo = false) {
  if (!aba || !traco.value) return
  const props = { x: aba.offsetLeft, width: aba.offsetWidth }
  if (instantaneo || semMovimento()) gsap.set(traco.value, props)
  else gsap.to(traco.value, { ...props, duration: 0.45, ease: 'power4.out', overwrite: 'auto' })
}
const ativa = () => abas.value?.querySelector<HTMLElement>('.aba.ativa')
const rota = useRoute()
watch(
  () => rota.path,
  async () => {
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
  <header class="relative z-20 flex h-16 shrink-0 items-center gap-10 border-b border-borda bg-fundo px-4">
    <!-- placeholder da marca -->
    <span class="grid h-9 w-[104px] place-items-center rounded-lg border border-dashed border-borda text-[12px] font-medium text-tinta-3">Logo</span>

    <nav ref="abas" class="relative flex h-full items-stretch gap-2 overflow-x-auto" aria-label="Navegação principal">
      <template v-if="ABAS_DA_CONTA[rota.meta.conta as string]">
        <RouterLink v-for="a in ABAS_DA_CONTA[rota.meta.conta as string]" :key="a.to" :to="a.to" class="aba" exact-active-class="ativa">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="a.icone" /></svg>
          {{ a.rotulo }}
        </RouterLink>
      </template>
      <template v-else>
        <RouterLink to="/mapa" class="aba" active-class="ativa">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14" /></svg>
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

    <div class="ml-auto flex items-center gap-3">
      <span class="hidden h-10 items-center gap-2 rounded-full bg-fundo-2 px-4 text-[15px] font-medium text-tinta-3 sm:inline-flex" title="Atividade: em breve">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" class="fill-none stroke-current stroke-[1.8]">
          <path d="M6 3h12v18l-6-3-6 3zM9 8h6M9 12h6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        Atividade
      </span>
      <RouterLink
        :to="sessao.usuario ? '/conta' : '/login'"
        class="flex items-center gap-2 text-tinta"
        :aria-label="sessao.usuario ? `Minha conta (${sessao.usuario.nome})` : 'Entrar'"
        :title="sessao.usuario ? sessao.usuario.nome : 'Entrar'"
      >
        <span class="grid size-10 place-items-center rounded-full bg-tinta text-white">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" class="fill-none stroke-current stroke-[1.8]">
            <path d="M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM5 20a7 7 0 0 1 14 0" stroke-linecap="round" />
          </svg>
        </span>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
      </RouterLink>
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
