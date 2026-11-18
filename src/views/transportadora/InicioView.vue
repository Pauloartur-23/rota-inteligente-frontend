<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { type AlertaTransp, api, type Membro, type Viagem, type Viagens } from '../../api'
import { ETAPAS, hora, STATUS } from '../../status'
import { useSessao } from '../../stores/sessao'
import { useAtualizar } from './atualizar'

// Início da transportadora: números do dia, alertas, próximas saídas, comparação com e sem o sistema e gráficos.
const sessao = useSessao()
type Comparacao = { agora: string; filaSemSistema: number; filaComSistema: number }
const { dados, erro, carregando } = useAtualizar(
  async () => {
    const [v, equipe, alertas, comparacao] = await Promise.all([
      api.get<Viagens>('/transportadora/viagens'),
      api.get<Membro[]>('/transportadora/equipe'),
      api.get<AlertaTransp[]>('/transportadora/alertas'),
      api.get<Comparacao>('/transportadora/comparacao'),
    ])
    return { ...v, equipe, alertas, comparacao }
  },
  { agora: '', viagens: [] as Viagem[], equipe: [] as Membro[], alertas: [] as AlertaTransp[], comparacao: null as Comparacao | null },
)

const v = computed(() => dados.value.viagens)
const conta = (f: (x: Viagem) => boolean) => v.value.filter(f).length
const etapaDe = (x: Viagem) => ETAPAS.find((e) => (e.status as readonly string[]).includes(x.status))?.id
const pontual = (x: Viagem) => !!x.chegadaPatio && !!x.janelaFim && x.chegadaPatio <= x.janelaFim

const cards = computed(() => [
  { rotulo: 'Viagens hoje', valor: v.value.length },
  { rotulo: 'Na estrada', valor: conta((x) => etapaDe(x) === 'estrada') },
  { rotulo: 'No porto', valor: conta((x) => etapaDe(x) === 'porto') },
  { rotulo: 'Concluídas', valor: conta((x) => x.status === 'concluido') },
  { rotulo: 'Atrasadas ou sem vaga', valor: conta((x) => x.status === 'atrasado' || x.status === 'perdeu_vaga'), alerta: true },
  { rotulo: 'Toneladas', valor: Math.round(v.value.reduce((s, x) => s + x.toneladas, 0)).toLocaleString('pt-BR') },
  { rotulo: 'Motoristas', valor: dados.value.equipe.filter((m) => m.perfil === 'motorista').length },
  { rotulo: 'Viagens sem motorista', valor: conta((x) => !x.motoristaId && x.status !== 'concluido'), alerta: true },
])

// Saídas sugeridas na próxima hora (relógio da simulação) de quem ainda não saiu
const proximas = computed(() => {
  const agora = +new Date(dados.value.agora || 0)
  return v.value
    .filter((x) => x.status === 'liberado' && x.saidaSugerida && +new Date(x.saidaSugerida) - agora <= 60 * 60_000)
    .sort((a, b) => +new Date(a.saidaSugerida!) - +new Date(b.saidaSugerida!))
})

type Barra = { rotulo: string; valor: number; cor: string }
const graficos = computed(() => {
  const porCliente = new Map<string, number>()
  for (const x of v.value) porCliente.set(x.cliente, (porCliente.get(x.cliente) ?? 0) + 1)
  return [
    {
      titulo: 'Viagens por etapa',
      barras: ETAPAS.map((e) => ({ rotulo: e.rotulo, valor: conta((x) => etapaDe(x) === e.id), cor: STATUS[e.status[e.status.length - 1]].cor })),
    },
    {
      titulo: 'Pontualidade (chegada até o fim da janela)',
      barras: [
        { rotulo: 'No horário', valor: conta(pontual), cor: '#05944f' },
        { rotulo: 'Fora da janela', valor: conta((x) => !!x.chegadaPatio && !pontual(x)), cor: '#ffc043' },
        { rotulo: 'Perdeu a vaga', valor: conta((x) => x.status === 'perdeu_vaga'), cor: '#e11900' },
        { rotulo: 'Ainda não chegou', valor: conta((x) => !x.chegadaPatio && x.status !== 'perdeu_vaga'), cor: '#757575' },
      ],
    },
    {
      titulo: 'Exportação e importação',
      barras: [
        { rotulo: 'Exportação', valor: conta((x) => x.navio?.tipoOperacao === 'exportacao'), cor: '#276ef1' },
        { rotulo: 'Importação', valor: conta((x) => x.navio?.tipoOperacao === 'importacao'), cor: '#ff6937' },
      ],
    },
    { titulo: 'Viagens por cliente', barras: [...porCliente].sort((a, b) => b[1] - a[1]).map(([rotulo, valor]) => ({ rotulo, valor, cor: '#000000' })) },
  ] satisfies { titulo: string; barras: Barra[] }[]
})
const largura = (b: Barra, barras: Barra[]) => `${(b.valor / Math.max(1, ...barras.map((x) => x.valor))) * 100}%`
const COR_ALERTA: Record<string, string> = { pausa: '#e11900', perdeu_vaga: '#e11900', recalculo: '#ffc043', retomada: '#05944f' }
</script>

<template>
  <main class="overflow-y-auto p-4 sm:p-6">
    <div class="mx-auto max-w-6xl">
      <h1 class="text-[24px] font-bold">{{ sessao.usuario?.organizacao?.nome ?? 'Transportadora' }}</h1>
      <p class="mb-4 text-tinta-2">
        Resumo do dia<span v-if="dados.agora"> · relógio da operação {{ hora(dados.agora) }}</span>. Atualiza sozinho a cada 30 segundos.
      </p>
      <p v-if="erro" role="alert" class="mb-4 text-perigo">{{ erro }}</p>
      <p v-else-if="!carregando && !v.length" class="mb-4">Nenhum caminhão ligado a esta transportadora ainda.</p>

      <section aria-label="Resumo" class="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div v-for="c in cards" :key="c.rotulo" class="rounded-xl bg-fundo-2 p-4">
          <p class="text-[13px] text-tinta-2">{{ c.rotulo }}</p>
          <p class="num text-[28px] font-bold" :class="c.alerta && c.valor ? 'text-perigo' : ''">{{ carregando ? '…' : c.valor }}</p>
        </div>
      </section>

      <section class="mt-3 grid gap-3 lg:grid-cols-3">
        <div class="rounded-xl bg-fundo-2 p-4" aria-labelledby="t-comp">
          <h2 id="t-comp" class="mb-2 font-bold">Com e sem o sistema</h2>
          <p class="text-[14px] text-tinta-2">Se todos saíssem às 08:00, agora haveria na fila da BR-280:</p>
          <p class="num text-[32px] font-bold text-perigo">{{ dados.comparacao?.filaSemSistema ?? '…' }} <span class="text-[15px] font-medium">caminhões</span></p>
          <p class="text-[14px] text-tinta-2">Com o sistema, esperando no pátio de triagem:</p>
          <p class="num text-[32px] font-bold text-sucesso">{{ dados.comparacao?.filaComSistema ?? '…' }} <span class="text-[15px] font-medium">caminhões</span></p>
        </div>

        <div class="rounded-xl bg-fundo-2 p-4" aria-labelledby="t-prox">
          <h2 id="t-prox" class="mb-2 font-bold">Próximas saídas (1 hora)</h2>
          <p v-if="!proximas.length" class="text-tinta-2">Nenhuma saída na próxima hora.</p>
          <ul class="grid gap-2 text-[14px]">
            <li v-for="x in proximas.slice(0, 6)" :key="x.id" class="flex justify-between gap-2">
              <span><strong class="num">{{ hora(x.saidaSugerida) }}</strong> · {{ x.placa }}</span>
              <span class="truncate text-tinta-2" :class="!x.motoristaId ? 'text-perigo' : ''">{{ x.motoristaId ? x.motorista : 'sem motorista' }}</span>
            </li>
          </ul>
          <RouterLink v-if="proximas.length > 6" to="/transportadora/viagens" class="mt-2 inline-block text-[14px] underline">Ver todas ({{ proximas.length }})</RouterLink>
        </div>

        <div class="rounded-xl bg-fundo-2 p-4" aria-labelledby="t-alertas">
          <h2 id="t-alertas" class="mb-2 font-bold">Alertas de hoje</h2>
          <p v-if="!dados.alertas.length" class="text-tinta-2">Nenhum alerta.</p>
          <ul class="grid max-h-56 gap-2 overflow-y-auto text-[14px]" aria-live="polite">
            <li v-for="a in dados.alertas" :key="a.id" class="flex gap-2">
              <span class="mt-1.5 size-2 shrink-0 rounded-full" :style="{ background: COR_ALERTA[a.tipo] ?? '#757575' }" aria-hidden="true" />
              <span><strong class="num">{{ hora(a.hora) }}</strong> {{ a.descricao }}</span>
            </li>
          </ul>
        </div>
      </section>

      <section aria-label="Gráficos" class="mt-3 grid gap-3 md:grid-cols-2">
        <figure v-for="g in graficos" :key="g.titulo" class="rounded-xl bg-fundo-2 p-4">
          <figcaption class="mb-3 font-bold">{{ g.titulo }}</figcaption>
          <p v-if="!g.barras.length" class="text-tinta-2">Sem dados.</p>
          <dl class="grid gap-2">
            <div v-for="b in g.barras" :key="b.rotulo" class="grid grid-cols-[minmax(0,8.5rem)_1fr_2rem] items-center gap-2 text-[13px]">
              <dt class="truncate" :title="b.rotulo">{{ b.rotulo }}</dt>
              <div class="h-3 rounded-full bg-fundo-3" aria-hidden="true">
                <div class="h-3 rounded-full" :style="{ width: largura(b, g.barras), background: b.cor }" />
              </div>
              <dd class="num text-right font-medium">{{ b.valor }}</dd>
            </div>
          </dl>
        </figure>
      </section>
    </div>
  </main>
</template>
