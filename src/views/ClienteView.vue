<script setup lang="ts">
// Página do cliente: digita o código do pedido (a carga dele num navio) e acompanha os caminhões que levam ou
// buscam essa carga, com o mapa ao lado. Posição e status ao vivo vêm do estado do mapa (store da operação).
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, type Caminhao, type PedidoCliente } from '../api'
import MapaFoco from '../components/MapaFoco.vue'
import { ETAPAS, hora, operacao, resumo, STATUS } from '../status'
import { useOperacao } from '../stores/operacao'

const op = useOperacao()
const rota = useRoute()
const router = useRouter()
const GUARDADO = 'rota-pedido' // último código, para o cliente não digitar de novo

const texto = ref('')
const pedido = ref<PedidoCliente | null>(null)
const erro = ref<string | null>(null)
const buscando = ref(false)
const selecionado = ref<number | null>(null)
const mapa = ref<InstanceType<typeof MapaFoco>>()

async function buscar(codigo: string, silencioso = false) {
  const c = codigo.trim().toUpperCase()
  if (!c) return
  if (!silencioso) {
    buscando.value = true
    erro.value = null
  }
  try {
    pedido.value = await api.get<PedidoCliente>(`/pedidos/${encodeURIComponent(c)}`)
    texto.value = c
    try {
      localStorage.setItem(GUARDADO, c)
    } catch {
      // sem armazenamento (aba anônima): só não lembra o código
    }
    if (rota.query.codigo !== c) void router.replace({ query: { codigo: c } })
  } catch (e) {
    if (!silencioso) {
      pedido.value = null
      erro.value = (e as Error).message
    }
  } finally {
    buscando.value = false
  }
}

// Viagens novas (cotas recalculadas, dia recomeçado) aparecem sem o cliente recarregar
let timer = 0
onMounted(() => {
  let salvo: string | null = null
  try {
    salvo = localStorage.getItem(GUARDADO)
  } catch {
    // sem armazenamento
  }
  const inicial = (rota.query.codigo as string | undefined) ?? salvo
  if (inicial) void buscar(inicial)
  timer = window.setInterval(() => pedido.value && buscar(pedido.value.codigo, true), 30_000)
})
onBeforeUnmount(() => clearInterval(timer))

const agora = computed(() => op.estado?.relogio.agora)
const porId = computed(() => new Map((op.estado?.caminhoes ?? []).map((c) => [c.id, c])))
const ids = computed(() => new Set(pedido.value?.viagens.map((v) => v.caminhaoId) ?? []))
const mostrar = (c: Caminhao) => ids.value.has(c.id)

/** Uma linha por viagem: a entregue e a perdida têm status fixo; a de agora segue o caminhão ao vivo. */
const viagens = computed(() =>
  (pedido.value?.viagens ?? []).map((v) => {
    const c = porId.value.get(v.caminhaoId)
    const status = v.status === 'usada' ? 'concluido' : v.status === 'expirada' ? 'perdeu_vaga' : (c?.status ?? 'liberado')
    const texto = v.status === 'usada' ? 'Carga entregue' : v.status === 'expirada' ? `Perdeu a janela das ${hora(v.janelaInicio)}` : c ? resumo(c, agora.value) : ''
    return { ...v, c, status, texto }
  }),
)
const etapas = computed(() =>
  ETAPAS.map((e) => ({ ...e, n: viagens.value.filter((v) => (e.status as readonly string[]).includes(v.status)).length })).filter((e) => e.n),
)
const progresso = computed(() => (pedido.value ? Math.min(1, pedido.value.toneladasFeitas / Math.max(1, pedido.value.toneladasNoNavio)) : 0))
const toneladas = (n: number) => `${Math.round(n).toLocaleString('pt-BR')} t`

function abrir(v: (typeof viagens.value)[number]) {
  selecionado.value = v.caminhaoId
  if (v.c) mapa.value?.voarPara(v.c)
}
</script>

<template>
  <!-- Mesmo layout do Mapa da operação: coluna lisa à esquerda e o mapa ao lado -->
  <div class="sem-barra flex min-h-0 flex-col gap-4 overflow-y-auto p-4 lg:flex-row lg:gap-5 lg:overflow-hidden">
    <aside class="sem-barra flex max-h-full w-full shrink-0 flex-col gap-6 self-start overflow-y-auto bg-fundo lg:w-[440px]">
      <header>
        <p class="rotulo">Cliente</p>
        <h1 class="mt-1 text-[34px] leading-tight font-bold tracking-tight">Acompanhe seu pedido</h1>
        <p class="mt-3 text-[18px] leading-snug text-tinta-2">Digite o código do pedido para ver os caminhões que levam ou buscam a sua carga.</p>
      </header>

      <form class="flex gap-2" @submit.prevent="buscar(texto)">
        <label class="sr-only" for="codigo-pedido">Código do pedido</label>
        <input
          id="codigo-pedido"
          v-model="texto"
          class="campo h-12 min-w-0 flex-1 font-mono text-[18px] tracking-[0.12em] uppercase"
          placeholder="PED-XXXXX"
          maxlength="12"
          autocomplete="off"
          spellcheck="false"
        />
        <button type="submit" class="botao h-12" :disabled="buscando || !texto.trim()">{{ buscando ? 'Buscando…' : 'Acompanhar' }}</button>
      </form>
      <p v-if="erro" role="alert" class="-mt-3 rounded-lg bg-perigo-fundo px-4 py-3 text-[14px] text-perigo">{{ erro }}</p>

      <template v-if="pedido">
        <section class="rounded-xl bg-fundo-2 p-4" aria-label="Pedido">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="font-mono text-[18px] font-bold">{{ pedido.codigo }}</p>
              <p class="truncate text-[14px] text-tinta-2">{{ pedido.empresa }}</p>
            </div>
            <span class="rounded-full bg-fundo px-2.5 py-1 text-[12px] font-medium">{{ pedido.navio.nome }}</span>
          </div>
          <p class="mt-3 text-[14px]">{{ operacao({ ...pedido.navio, id: 0, terminalId: 0, empresaIds: [] }) }}</p>
          <p class="text-[14px] text-tinta-2">{{ pedido.terminal }}</p>
          <div class="mt-4">
            <div class="num flex justify-between text-[13px]">
              <span>{{ pedido.navio.tipoOperacao === 'exportacao' ? 'Já no armazém' : 'Já retirado' }}</span>
              <span>{{ toneladas(pedido.toneladasFeitas) }} de {{ toneladas(pedido.toneladasNoNavio) }}</span>
            </div>
            <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-fundo-3" role="progressbar" :aria-valuenow="Math.round(progresso * 100)" aria-valuemin="0" aria-valuemax="100">
              <div class="h-full rounded-full bg-tinta" :style="{ width: `${progresso * 100}%` }" />
            </div>
          </div>
        </section>

        <section v-if="etapas.length" class="grid grid-cols-2 gap-3" aria-label="Onde estão os caminhões">
          <div v-for="e in etapas" :key="e.id" class="rounded-xl bg-fundo-2 p-4">
            <p class="rotulo">{{ e.rotulo }}</p>
            <p class="num text-[28px] font-bold">{{ e.n }}</p>
          </div>
        </section>

        <section aria-labelledby="t-caminhoes">
          <h2 id="t-caminhoes" class="mb-1 text-[18px] font-bold">Caminhões do pedido</h2>
          <p class="mb-3 text-[13px] text-tinta-3">Uma linha por viagem de hoje. Toque para ver no mapa.</p>
          <p v-if="!viagens.length" class="py-6 text-center text-[14px] text-tinta-3">Nenhum caminhão com cota para este pedido hoje.</p>
          <ul v-else class="divide-y divide-borda">
            <li v-for="v in viagens" :key="`${v.caminhaoId}-${v.janelaInicio}`">
              <button
                type="button"
                class="num flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left text-[14px] hover:bg-fundo-2"
                :class="selecionado === v.caminhaoId && 'bg-fundo-2'"
                @click="abrir(v)"
              >
                <span class="size-3 shrink-0 rounded-full" :style="{ background: STATUS[v.status].cor }" aria-hidden="true" />
                <span class="font-mono font-bold">{{ v.placa }}</span>
                <span class="min-w-0 flex-1">
                  <span class="block">{{ STATUS[v.status].rotulo }}</span>
                  <span class="block truncate text-[12px] text-tinta-3">{{ v.texto }}</span>
                </span>
                <span class="shrink-0 text-right text-[12px] text-tinta-3">janela<br />{{ hora(v.janelaInicio) }}</span>
              </button>
            </li>
          </ul>
        </section>
      </template>
    </aside>

    <MapaFoco ref="mapa" :mostrar="mostrar" :selecionado="selecionado" :zoom="9" />
  </div>
</template>
