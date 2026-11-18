<script setup lang="ts">
import Icone from '../../components/Icone.vue'
// Fluxo do Carga Online (Paranaguá): o PORTO dá a cota diária a cada terminal; o TERMINAL divide entre as
// transportadoras; cada transportadora usa as dela na ordem da fila. Mesmo componente nos dois modos.
import { computed, reactive, ref, watch } from 'vue'
import { api, type Painel } from '../../api'
import { useOperacao } from '../../stores/operacao'
import { usePainel } from '../../stores/painel'

const props = defineProps<{ modo: 'porto' | 'terminal' }>()

const p = usePainel()
const op = useOperacao()
const aviso = ref('')
const erro = ref('')
const salvando = ref(false)

type Terminal = Painel['terminais'][number]
const terminais = computed(() => (props.modo === 'porto' ? (p.painel?.terminais ?? []) : p.terminal ? [p.terminal] : []))
const dividido = (t: Terminal) => t.distribuicao.reduce((s, d) => s + d.quantidade, 0)
const usado = (t: Terminal) => t.distribuicao.reduce((s, d) => s + d.usadasHoje, 0)
const pct = (a: number, b: number) => (b ? Math.min(100, (a / b) * 100) : 0)

async function enviar(fn: () => Promise<unknown>, ok: string) {
  salvando.value = true
  erro.value = ''
  try {
    await fn()
    aviso.value = ok
    await Promise.all([p.carregar(), op.carregar()])
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    salvando.value = false
  }
}

// ---------- Porto: cota diária por terminal ----------
const cotaEditada = reactive<Record<number, number>>({})
watch(
  () => p.painel?.terminais,
  (ts) => {
    for (const t of ts ?? []) cotaEditada[t.id] ??= t.cotaDiaria // não apaga o que o porto está digitando
  },
  { immediate: true },
)
const salvarCota = (t: Terminal) =>
  enviar(() => api.put(`/terminais/${t.id}/cota-diaria`, { cotaDiaria: cotaEditada[t.id] }), `${t.nome} agora recebe ${cotaEditada[t.id]} cotas por dia.`)

// ---------- Terminal: divisão entre as transportadoras ----------
const divisao = reactive<Record<number, number>>({})
function recarregarDivisao() {
  const t = p.terminal
  for (const tr of p.transportadoras) divisao[tr.id] = t?.distribuicao.find((d) => d.transportadoraId === tr.id)?.quantidade ?? 0
}
watch(() => [p.terminalId, p.transportadoras.map((t) => t.id).join()], recarregarDivisao, { immediate: true })
const totalDivisao = computed(() => p.transportadoras.reduce((s, t) => s + (Number(divisao[t.id]) || 0), 0))
const sobra = computed(() => (p.terminal?.cotaDiaria ?? 0) - totalDivisao.value)
const mudou = computed(() => p.transportadoras.some((t) => (Number(divisao[t.id]) || 0) !== (p.terminal?.distribuicao.find((d) => d.transportadoraId === t.id)?.quantidade ?? 0)))

/** Divide a cota toda proporcionalmente à frota de cada transportadora (sobras para as maiores frotas). */
function dividirPelaFrota() {
  const cota = p.terminal?.cotaDiaria ?? 0
  const frota = p.transportadoras.reduce((s, t) => s + t.caminhoes, 0)
  if (!frota) return
  const base = p.transportadoras.map((t) => ({ t, n: Math.floor((cota * t.caminhoes) / frota) }))
  let resto = cota - base.reduce((s, b) => s + b.n, 0)
  for (const b of [...base].sort((a, c) => c.t.caminhoes - a.t.caminhoes)) if (resto-- > 0) b.n++
  for (const b of base) divisao[b.t.id] = b.n
}
const ajustar = (id: number, d: number) => (divisao[id] = Math.max(0, (Number(divisao[id]) || 0) + d))

const salvarDivisao = () =>
  enviar(
    () => api.put(`/terminais/${p.terminalId}/distribuicao`, { itens: p.transportadoras.map((t) => ({ transportadoraId: t.id, quantidade: Number(divisao[t.id]) || 0 })) }),
    `Divisão salva: ${totalDivisao.value} de ${p.terminal?.cotaDiaria} cotas.`,
  )

// ---------- Terminal: pausar e retomar (chuva, pane) ----------
const motivo = ref('Chuva forte')
const pausar = () => enviar(() => api.post(`/terminais/${p.terminalId}/pausar`, { motivo: motivo.value }), 'Terminal pausado: as horas de saída foram recalculadas.')
const retomar = () => enviar(() => api.post(`/terminais/${p.terminalId}/retomar`), 'Terminal retomado.')
</script>

<template>
  <div class="mx-auto flex max-w-[1100px] flex-col gap-5">
    <header>
      <h1 class="text-[22px] font-bold">{{ modo === 'porto' ? 'Cotas dos terminais' : 'Cotas das transportadoras' }}</h1>
      <p class="text-[14px] text-tinta-2">
        <template v-if="modo === 'porto'">O porto define quantos caminhões por dia cada terminal recebe. O terminal divide essas cotas entre as transportadoras.</template>
        <template v-else>O porto deu uma cota diária a este terminal. Divida entre as transportadoras: cada uma usa as dela na ordem da fila.</template>
      </p>
    </header>

    <!-- Fluxo -->
    <ol class="flex flex-wrap items-center gap-2 text-[13px] font-medium" aria-label="Fluxo das cotas">
      <li class="rounded-full px-3 py-1.5" :class="modo === 'porto' ? 'bg-tinta text-white' : 'bg-fundo-3'">Porto</li>
      <li aria-hidden="true" class="text-tinta-3">→</li>
      <li class="rounded-full px-3 py-1.5" :class="modo === 'terminal' ? 'bg-tinta text-white' : 'bg-fundo-3'">Terminal</li>
      <li aria-hidden="true" class="text-tinta-3">→</li>
      <li class="rounded-full bg-fundo-3 px-3 py-1.5">Transportadora</li>
      <li aria-hidden="true" class="text-tinta-3">→</li>
      <li class="rounded-full bg-fundo-3 px-3 py-1.5">Caminhão (na ordem da fila)</li>
    </ol>

    <p v-if="aviso" class="flex items-center justify-between gap-3 rounded-lg bg-fundo-2 px-4 py-3 text-[14px]" role="status">
      {{ aviso }}<button class="text-tinta-3" aria-label="Fechar aviso" @click="aviso = ''"><Icone nome="cross-small" class="text-[18px]" /></button>
    </p>
    <p v-if="erro" class="rounded-lg bg-perigo-fundo px-4 py-3 text-[14px] text-perigo" role="alert">{{ erro }}</p>
    <p v-if="!p.painel" class="text-[14px] text-tinta-2">Carregando…</p>

    <article v-for="t in terminais" :key="t.id" class="rounded-xl border border-borda">
      <div class="flex flex-wrap items-start justify-between gap-4 p-5">
        <div>
          <div class="flex items-center gap-2">
            <h2 class="text-[20px] font-bold">{{ t.nome }}</h2>
            <span class="rounded-full px-2.5 py-0.5 text-[12px] font-medium" :class="t.status === 'pausado' ? 'bg-perigo-fundo text-perigo' : 'bg-sucesso-fundo text-sucesso'">
              {{ t.status === 'pausado' ? `Pausado: ${t.motivoPausa}` : 'Operando' }}
            </span>
          </div>
          <p class="num mt-1 text-[14px] text-tinta-2">{{ t.capacidadeDescargaPorHora }} caminhões/h · {{ t.vagasPatio }} vagas no pátio</p>
        </div>

        <form v-if="modo === 'porto'" class="flex items-end gap-2" @submit.prevent="salvarCota(t)">
          <label class="flex flex-col gap-1.5">
            <span class="rotulo">Cota diária</span>
            <input v-model.number="cotaEditada[t.id]" class="campo num w-[110px]" type="number" min="0" max="5000" required />
          </label>
          <button class="botao" :disabled="salvando || cotaEditada[t.id] === t.cotaDiaria">Salvar</button>
        </form>
        <div v-else class="text-right">
          <p class="num text-[28px] leading-none font-bold">{{ t.cotaDiaria }}</p>
          <p class="mt-1 text-[13px] text-tinta-2">cotas/dia dadas pelo porto</p>
        </div>
      </div>

      <!-- Resumo -->
      <dl class="num grid grid-cols-2 gap-px border-t border-borda bg-borda sm:grid-cols-4">
        <div class="bg-fundo p-4"><dt class="rotulo">Cota diária</dt><dd class="text-[20px] font-bold">{{ t.cotaDiaria }}</dd></div>
        <div class="bg-fundo p-4"><dt class="rotulo">Divididas</dt><dd class="text-[20px] font-bold">{{ dividido(t) }}</dd></div>
        <div class="bg-fundo p-4"><dt class="rotulo">Usadas hoje</dt><dd class="text-[20px] font-bold">{{ usado(t) }}</dd></div>
        <div class="bg-fundo p-4"><dt class="rotulo">No pool (sem caminhão)</dt><dd class="text-[20px] font-bold">{{ t.semCaminhao }}</dd></div>
      </dl>

      <!-- Porto: divisão do terminal só para leitura -->
      <ul v-if="modo === 'porto'" class="flex flex-col gap-3 border-t border-borda p-5">
        <li v-for="d in t.distribuicao" :key="d.transportadoraId" class="grid grid-cols-[minmax(140px,220px)_1fr_auto] items-center gap-3 text-[14px]">
          <span class="truncate font-medium">{{ p.nomeTransportadora.get(d.transportadoraId) }}</span>
          <span class="h-2 overflow-hidden rounded-full bg-fundo-3">
            <span class="block h-full rounded-full bg-tinta" :style="{ width: `${pct(d.quantidade, t.cotaDiaria)}%` }" />
          </span>
          <span class="num text-tinta-2">{{ d.usadasHoje }}/{{ d.quantidade }} usadas</span>
        </li>
        <li v-if="!t.distribuicao.length" class="text-[14px] text-tinta-2">O terminal ainda não dividiu as cotas: a fila anda sem limite por transportadora.</li>
      </ul>
    </article>

    <!-- Terminal: editor da divisão -->
    <section v-if="modo === 'terminal' && p.terminal" class="rounded-xl border border-borda">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-borda p-5">
        <div>
          <h2 class="text-[18px] font-bold">Divisão entre as transportadoras</h2>
          <p class="num text-[14px]" :class="sobra < 0 ? 'text-perigo' : 'text-tinta-2'">
            {{ totalDivisao }} de {{ p.terminal.cotaDiaria }} cotas
            {{ sobra < 0 ? `· ${-sobra} acima da cota do porto` : sobra ? `· ${sobra} sem dono (vão para o pool)` : '· tudo dividido' }}
          </p>
        </div>
        <div class="flex gap-2">
          <button class="botao-2" @click="dividirPelaFrota">Dividir pela frota</button>
          <button class="botao-2" :disabled="!mudou" @click="recarregarDivisao">Desfazer</button>
          <button class="botao" :disabled="salvando || sobra < 0 || !mudou" @click="salvarDivisao">Salvar divisão</button>
        </div>
      </div>
      <ul>
        <li v-for="tr in p.transportadoras" :key="tr.id" class="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-borda px-5 py-3 last:border-b-0 sm:grid-cols-[minmax(180px,1fr)_minmax(120px,1fr)_auto]">
          <div>
            <p class="font-medium">{{ tr.nome }}</p>
            <p class="num text-[13px] text-tinta-3">
              {{ tr.caminhoes }} caminhões · {{ p.terminal.distribuicao.find((d) => d.transportadoraId === tr.id)?.usadasHoje ?? 0 }} cotas usadas hoje
            </p>
          </div>
          <span class="hidden h-2 overflow-hidden rounded-full bg-fundo-3 sm:block">
            <span class="block h-full rounded-full bg-tinta transition-[width] duration-300" :style="{ width: `${pct(Number(divisao[tr.id]) || 0, p.terminal.cotaDiaria)}%` }" />
          </span>
          <div class="flex items-center gap-1">
            <button class="botao-2 w-10 px-0" :aria-label="`Menos uma cota para ${tr.nome}`" @click="ajustar(tr.id, -1)">−</button>
            <input v-model.number="divisao[tr.id]" class="campo num w-[72px] text-center" type="number" min="0" :aria-label="`Cotas de ${tr.nome}`" />
            <button class="botao-2 w-10 px-0" :aria-label="`Mais uma cota para ${tr.nome}`" @click="ajustar(tr.id, 1)">+</button>
          </div>
        </li>
        <li v-if="!p.transportadoras.length" class="p-5 text-[14px] text-tinta-2">Nenhuma transportadora cadastrada pelo porto.</li>
      </ul>
      <p class="border-t border-borda px-5 py-3 text-[13px] text-tinta-3">A divisão vale para as cotas geradas no início do próximo dia (08:00). As cotas já entregues hoje continuam valendo.</p>
    </section>

    <!-- Terminal: imprevistos -->
    <section v-if="modo === 'terminal' && p.terminal" class="flex flex-wrap items-end gap-3 rounded-xl border border-borda p-5">
      <div class="mr-auto">
        <h2 class="text-[18px] font-bold">Imprevistos</h2>
        <p class="text-[14px] text-tinta-2">Pausar segura os caminhões na origem e recalcula as horas de saída.</p>
      </div>
      <template v-if="p.terminal.status === 'operando'">
        <label class="flex flex-col gap-1.5">
          <span class="rotulo">Motivo</span>
          <input v-model="motivo" class="campo w-[220px]" maxlength="120" />
        </label>
        <button class="botao bg-perigo" :disabled="salvando || !motivo.trim()" @click="pausar">Pausar terminal</button>
      </template>
      <button v-else class="botao" :disabled="salvando" @click="retomar">Retomar operação</button>
    </section>
  </div>
</template>
