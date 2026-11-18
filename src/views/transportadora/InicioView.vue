<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { type AlertaTransp, api, type Membro, type Viagem, type Viagens } from '../../api'
import { ETAPAS, hora } from '../../status'
import { useSessao } from '../../stores/sessao'
import GraficoColunas from './GraficoColunas.vue'
import GraficoRosca from './GraficoRosca.vue'
import PaginaTransp from './PaginaTransp.vue'
import { useAtualizar } from './atualizar'

// Início da transportadora: números do dia, comparação com e sem o sistema, próximas saídas, alertas e gráficos.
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

const metricas = computed(() => [
  { rotulo: 'Viagens hoje', valor: v.value.length, destaque: true },
  { rotulo: 'Na estrada', valor: conta((x) => etapaDe(x) === 'estrada') },
  { rotulo: 'No porto', valor: conta((x) => etapaDe(x) === 'porto') },
  { rotulo: 'Concluídas', valor: conta((x) => x.status === 'concluido') },
  { rotulo: 'Atrasadas ou sem vaga', valor: conta((x) => x.status === 'atrasado' || x.status === 'perdeu_vaga') },
  { rotulo: 'Viagens sem motorista', valor: conta((x) => !x.motoristaId && x.status !== 'concluido') },
  { rotulo: 'Toneladas', valor: Math.round(v.value.reduce((s, x) => s + x.toneladas, 0)).toLocaleString('pt-BR') },
  { rotulo: 'Motoristas', valor: dados.value.equipe.filter((m) => m.perfil === 'motorista').length },
])

// Saídas sugeridas na próxima hora (relógio da simulação) de quem ainda não saiu
const proximas = computed(() => {
  const agora = +new Date(dados.value.agora || 0)
  return v.value
    .filter((x) => x.status === 'liberado' && x.saidaSugerida && +new Date(x.saidaSugerida) - agora <= 60 * 60_000)
    .sort((a, b) => +new Date(a.saidaSugerida!) - +new Date(b.saidaSugerida!))
})

type Barra = { rotulo: string; valor: number }
const graficos = computed<{ titulo: string; barras: Barra[] }[]>(() => {
  const porCliente = new Map<string, number>()
  for (const x of v.value) porCliente.set(x.cliente, (porCliente.get(x.cliente) ?? 0) + 1)
  return [
    { titulo: 'Viagens por etapa', barras: ETAPAS.map((e) => ({ rotulo: e.rotulo, valor: conta((x) => etapaDe(x) === e.id) })) },
    { titulo: 'Viagens por cliente', barras: [...porCliente].sort((a, b) => b[1] - a[1]).map(([rotulo, valor]) => ({ rotulo, valor })) },
  ]
})
// Roscas: pontualidade e tipo de operação
const pontualidade = computed(() => [
  { rotulo: 'No horário', valor: conta(pontual) },
  { rotulo: 'Fora da janela', valor: conta((x) => !!x.chegadaPatio && !pontual(x)) },
  { rotulo: 'Perdeu a vaga', valor: conta((x) => x.status === 'perdeu_vaga') },
  { rotulo: 'Ainda não chegou', valor: conta((x) => !x.chegadaPatio && x.status !== 'perdeu_vaga') },
])
const operacoes = computed(() => [
  { rotulo: 'Exportação', valor: conta((x) => x.navio?.tipoOperacao === 'exportacao') },
  { rotulo: 'Importação', valor: conta((x) => x.navio?.tipoOperacao === 'importacao') },
])
// Colunas: saídas sugeridas por hora do dia, com a hora atual da operação em preto
const porHora = computed(() => {
  const m = new Map<number, number>()
  for (const x of v.value) if (x.saidaSugerida) m.set(new Date(x.saidaSugerida).getHours(), (m.get(new Date(x.saidaSugerida).getHours()) ?? 0) + 1)
  if (!m.size) return []
  const hs = [...m.keys()]
  const agoraH = dados.value.agora ? new Date(dados.value.agora).getHours() : -1
  const cols = []
  for (let h = Math.min(...hs); h <= Math.max(...hs); h++) cols.push({ rotulo: `${String(h).padStart(2, '0')}h`, valor: m.get(h) ?? 0, atual: h === agoraH })
  return cols
})
const largura = (b: Barra, barras: Barra[]) => `${(b.valor / Math.max(1, ...barras.map((x) => x.valor))) * 100}%`
</script>

<template>
  <PaginaTransp :titulo="sessao.usuario?.organizacao?.nome ?? 'Transportadora'">
    <template #sub>
      Resumo do dia<span v-if="dados.agora"> · relógio da operação {{ hora(dados.agora) }}</span> · atualiza a cada 30 segundos
    </template>
    <template #acoes>
      <RouterLink to="/transportadora/viagens" class="tp-botao">Ver viagens</RouterLink>
    </template>

    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
    <p v-else-if="!carregando && !v.length" class="tp-vazio">Nenhum caminhão ligado a esta transportadora ainda.</p>

    <dl class="tp-grade metricas" aria-label="Resumo do dia">
      <div v-for="m in metricas" :key="m.rotulo" class="tp-metrica" :class="{ destaque: m.destaque }">
        <dt>{{ m.rotulo }}</dt>
        <dd>{{ carregando ? '…' : m.valor }}</dd>
      </div>
    </dl>

    <div class="tp-grade g3">
      <section class="tp-cartao" aria-labelledby="t-comp">
        <h2 id="t-comp">Com e sem o sistema</h2>
        <dl class="tp-dados">
          <div><dt>Fila na BR-280 se todos saíssem às 08:00</dt><dd class="comp tp-num">{{ dados.comparacao?.filaSemSistema ?? '…' }}</dd></div>
          <div><dt>Esperando no pátio de triagem agora</dt><dd class="comp tp-num">{{ dados.comparacao?.filaComSistema ?? '…' }}</dd></div>
        </dl>
        <p class="tp-nota">Caminhões, no relógio da operação.</p>
      </section>

      <section class="tp-cartao" aria-labelledby="t-prox">
        <h2 id="t-prox">Próximas saídas <small>próxima hora</small></h2>
        <p v-if="!proximas.length" class="tp-nota">Nenhuma saída na próxima hora.</p>
        <ul v-else class="tp-lista">
          <li v-for="x in proximas.slice(0, 5)" :key="x.id" class="saida">
            <strong class="tp-num">{{ hora(x.saidaSugerida) }}</strong>
            <span class="tp-mono">{{ x.placa }}</span>
            <span class="motorista" :class="{ 'tp-fraco': !x.motoristaId }">{{ x.motoristaId ? x.motorista : 'Sem motorista' }}</span>
          </li>
        </ul>
        <RouterLink v-if="proximas.length > 5" to="/transportadora/viagens" class="tp-link">Ver todas ({{ proximas.length }})</RouterLink>
      </section>

      <section class="tp-cartao" aria-labelledby="t-alertas">
        <h2 id="t-alertas">Alertas de hoje</h2>
        <p v-if="!dados.alertas.length" class="tp-nota">Nenhum alerta.</p>
        <ul v-else class="tp-lista alertas" aria-live="polite">
          <li v-for="a in dados.alertas" :key="a.id">
            <strong class="tp-num">{{ hora(a.hora) }}</strong> {{ a.descricao }}
          </li>
        </ul>
      </section>
    </div>

    <div class="tp-grade g2">
      <figure class="tp-cartao">
        <figcaption><h3>Pontualidade <small class="tp-fraco">chegada ao pátio até o fim da janela</small></h3></figcaption>
        <GraficoRosca :partes="pontualidade" centro="viagens" />
      </figure>
      <figure class="tp-cartao">
        <figcaption><h3>Exportação e importação</h3></figcaption>
        <GraficoRosca :partes="operacoes" centro="viagens" />
      </figure>
    </div>

    <figure v-if="porHora.length" class="tp-cartao">
      <figcaption><h3>Saídas por hora <small class="tp-fraco">a coluna preta é a hora atual da operação</small></h3></figcaption>
      <GraficoColunas :colunas="porHora" />
    </figure>

    <div class="tp-grade g2">
      <figure v-for="g in graficos" :key="g.titulo" class="tp-cartao">
        <figcaption><h3>{{ g.titulo }}</h3></figcaption>
        <p v-if="!g.barras.length" class="tp-nota">Sem dados.</p>
        <dl class="tp-barras">
          <div v-for="b in g.barras" :key="b.rotulo">
            <dt :title="b.rotulo">{{ b.rotulo }}</dt>
            <span class="tp-trilho" aria-hidden="true"><div :style="{ width: largura(b, g.barras) }" /></span>
            <dd>{{ b.valor }}</dd>
          </div>
        </dl>
      </figure>
    </div>
  </PaginaTransp>
</template>

<style scoped>
.comp {
  font-size: 28px;
  font-weight: 700;
  text-align: right;
}
.saida {
  display: grid;
  grid-template-columns: auto auto 1fr;
  align-items: center;
  gap: 12px;
}
.motorista {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: right;
}
.alertas {
  max-height: 240px;
  overflow-y: auto;
}
figure {
  margin: 0;
}
</style>
