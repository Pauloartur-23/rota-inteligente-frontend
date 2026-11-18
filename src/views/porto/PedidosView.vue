<script setup lang="ts">
// Pedidos (carga de cada cliente num navio), quanto do navio já foi cheio/esvaziado e em que pé estão os caminhões
// de cada pedido. Porto vê todos os terminais; o Terminal vê só os navios dele.
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import type { CaminhaoDoPedido, Painel, StatusCaminhao } from '../../api'
import { data, ETAPAS, hora, STATUS } from '../../status'
import { useOperacao } from '../../stores/operacao'
import { usePainel } from '../../stores/painel'

const props = defineProps<{ soDoTerminal?: boolean }>()

const p = usePainel()
const { estado } = storeToRefs(useOperacao())

const navios = computed(() => (p.painel?.navios ?? []).filter((n) => !props.soDoTerminal || n.terminalId === p.terminalId))

// O painel chega a cada 5 s; o status do caminhão vem do mapa, que é atualizado a cada segundo
const statusAoVivo = computed(() => new Map(estado.value?.caminhoes.map((c) => [c.id, c.status]) ?? []))
// só a viagem em andamento segue o caminhão ao vivo; as outras do carrossel têm o próprio status (concluída/próxima)
const status = (c: CaminhaoDoPedido): StatusCaminhao => (c.atual ? (statusAoVivo.value.get(c.id) ?? c.status) : c.status)

const pct = (feito: number, total: number) => (total ? Math.min(100, Math.round((feito / total) * 100)) : 0)
const ton = (n: number) => `${Math.round(n).toLocaleString('pt-BR')} t`

type Navio = Painel['navios'][number]
const STATUS_NAVIO: Record<string, string> = { programado: 'Programado', atracado: 'Atracado', concluido: 'Concluído' }
const textoProgresso = (n: Navio) => (n.tipoOperacao === 'exportacao' ? 'carga já entregue no armazém para embarque' : 'carga já retirada do navio')

/** Caminhões do pedido por etapa (na origem → na estrada → no porto → concluídos), para a barra segmentada. */
const COR_ETAPA: Record<(typeof ETAPAS)[number]['id'], string> = {
  origem: STATUS.liberado.cor,
  estrada: STATUS.a_caminho.cor,
  porto: STATUS.no_patio.cor,
  volta: STATUS.retornando.cor,
  concluido: STATUS.concluido.cor,
}
function porEtapa(cams: CaminhaoDoPedido[]) {
  return ETAPAS.map((e) => {
    const n = cams.filter((c) => (e.status as readonly StatusCaminhao[]).includes(status(c))).length
    return { ...e, n, cor: COR_ETAPA[e.id] }
  })
}
function porTransportadora(cams: CaminhaoDoPedido[]) {
  const m = new Map<string, number>()
  for (const c of cams) {
    const nome = p.nomeTransportadora.get(c.transportadoraId ?? -1) ?? 'Sem transportadora'
    m.set(nome, (m.get(nome) ?? 0) + 1)
  }
  return [...m]
}
</script>

<template>
  <div class="mx-auto flex max-w-[1100px] flex-col gap-5">
    <header>
      <h1 class="text-[22px] font-bold">Pedidos e navios</h1>
      <p class="text-[14px] text-tinta-2">Quanto de cada navio já foi movimentado e onde estão os caminhões de cada pedido. Atualiza sozinho.</p>
    </header>

    <p v-if="!p.painel" class="text-[14px] text-tinta-2">Carregando…</p>
    <p v-else-if="!navios.length" class="text-[14px] text-tinta-2">Nenhum navio programado.</p>

    <article v-for="n in navios" :key="n.id" class="rounded-xl border border-borda">
      <div class="flex flex-wrap items-start justify-between gap-4 p-5">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="text-[20px] font-bold">{{ n.nome }}</h2>
            <span class="rounded-full px-2.5 py-0.5 text-[12px] font-medium" :class="n.status === 'atracado' ? 'bg-sucesso-fundo text-sucesso' : 'bg-fundo-3 text-tinta-2'">
              {{ STATUS_NAVIO[n.status] ?? n.status }}
            </span>
          </div>
          <p class="mt-1 text-[14px] text-tinta-2">
            {{ n.tipoOperacao === 'exportacao' ? 'Exportação' : 'Importação' }} · {{ n.produto }} · atracação {{ data(n.previsaoAtracacao) }} {{ hora(n.previsaoAtracacao) }}
          </p>
        </div>
        <div class="text-right">
          <p class="num text-[28px] leading-none font-bold">{{ pct(n.toneladasFeitas, n.toneladasTotais) }}%</p>
          <p class="num mt-1 text-[13px] text-tinta-2">{{ ton(n.toneladasFeitas) }} de {{ ton(n.toneladasTotais) }}</p>
        </div>
      </div>
      <div class="px-5">
        <div class="h-3 overflow-hidden rounded-full bg-fundo-3" role="progressbar" :aria-valuenow="pct(n.toneladasFeitas, n.toneladasTotais)" aria-valuemin="0" aria-valuemax="100" :aria-label="`Progresso do ${n.nome}`">
          <div class="h-full rounded-full bg-tinta transition-[width] duration-700" :style="{ width: `${pct(n.toneladasFeitas, n.toneladasTotais)}%` }" />
        </div>
        <p class="mt-1.5 text-[12px] text-tinta-3">{{ textoProgresso(n) }}</p>
      </div>

      <ul class="mt-4 border-t border-borda">
        <li v-for="ped in n.pedidos" :key="ped.empresaId" class="grid gap-3 border-b border-borda px-5 py-4 last:border-b-0 md:grid-cols-[minmax(160px,1fr)_minmax(200px,1.3fr)_minmax(220px,1.5fr)] md:items-center">
          <div>
            <p class="font-medium">{{ ped.empresa }}</p>
            <p class="text-[13px] text-tinta-3">{{ ped.tipo }}</p>
            <p v-if="ped.codigo" class="font-mono text-[12px] text-tinta-2" title="Código para o cliente acompanhar em /cliente">{{ ped.codigo }}</p>
          </div>

          <div>
            <div class="flex items-baseline justify-between text-[13px]">
              <span class="num font-medium">{{ pct(ped.toneladasFeitas, ped.toneladasNoNavio) }}%</span>
              <span class="num text-tinta-2">{{ ton(ped.toneladasFeitas) }} / {{ ton(ped.toneladasNoNavio) }}</span>
            </div>
            <div class="mt-1 h-2 overflow-hidden rounded-full bg-fundo-3">
              <div class="h-full rounded-full bg-tinta-2 transition-[width] duration-700" :style="{ width: `${pct(ped.toneladasFeitas, ped.toneladasNoNavio)}%` }" />
            </div>
          </div>

          <div>
            <template v-if="ped.caminhoes.length">
              <div class="flex h-2 overflow-hidden rounded-full bg-fundo-3" :aria-label="`${ped.caminhoes.length} caminhões com cota hoje`">
                <div v-for="e in porEtapa(ped.caminhoes)" :key="e.id" class="h-full transition-[width] duration-700" :style="{ width: `${(e.n / ped.caminhoes.length) * 100}%`, background: e.cor }" />
              </div>
              <p class="num mt-1.5 flex flex-wrap gap-x-3 text-[12px] text-tinta-2">
                <span v-for="e in porEtapa(ped.caminhoes).filter((x) => x.n)" :key="e.id" class="inline-flex items-center gap-1">
                  <span class="size-2 rounded-full" :style="{ background: e.cor }" />{{ e.n }} {{ e.rotulo.toLowerCase() }}
                </span>
              </p>
              <p class="mt-1 text-[12px] text-tinta-3">{{ porTransportadora(ped.caminhoes).map(([t, k]) => `${t} ${k}`).join(' · ') }}</p>
            </template>
            <p v-else class="text-[13px] text-tinta-3">Nenhum caminhão com cota hoje</p>
          </div>
        </li>
      </ul>
    </article>
  </div>
</template>
