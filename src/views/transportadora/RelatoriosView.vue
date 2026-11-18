<script setup lang="ts">
import { computed } from 'vue'
import { api, type Membro, type Viagem, type Viagens } from '../../api'
import { hora, minutos } from '../../status'
import { useSessao } from '../../stores/sessao'
import GraficoRosca from './GraficoRosca.vue'
import PaginaTransp from './PaginaTransp.vue'
import { useAtualizar } from './atualizar'

// Relatório do dia: números, pontualidade, por cliente e por motorista. Imprime ou salva em PDF pelo navegador.
const sessao = useSessao()
const { dados, erro, carregando } = useAtualizar(
  async () => {
    const [v, equipe] = await Promise.all([api.get<Viagens>('/transportadora/viagens'), api.get<Membro[]>('/transportadora/equipe')])
    return { ...v, motoristas: equipe.filter((m) => m.perfil === 'motorista') }
  },
  { agora: '', viagens: [] as Viagem[], motoristas: [] as Membro[] },
)
const v = computed(() => dados.value.viagens)
const pontual = (x: Viagem) => !!x.chegadaPatio && !!x.janelaFim && x.chegadaPatio <= x.janelaFim
const soma = (xs: Viagem[], f: (x: Viagem) => number | null) => xs.reduce((s, x) => s + (f(x) ?? 0), 0)
const media = (ns: number[]) => (ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : 0)
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—')

const resumo = computed(() => {
  const concl = v.value.filter((x) => x.status === 'concluido')
  const chegaram = v.value.filter((x) => x.chegadaPatio)
  const esperas = v.value.map((x) => x.esperaPatioMin).filter((n): n is number => n != null)
  return [
    { rotulo: 'Viagens', valor: v.value.length },
    { rotulo: 'Concluídas', valor: `${concl.length} (${pct(concl.length, v.value.length)})` },
    { rotulo: 'Toneladas entregues', valor: soma(concl, (x) => x.toneladas).toLocaleString('pt-BR') },
    { rotulo: 'Chegaram no horário', valor: pct(chegaram.filter(pontual).length, chegaram.length) },
    { rotulo: 'Espera média no pátio', valor: esperas.length ? minutos(media(esperas)) : '—' },
    { rotulo: 'Km planejados', valor: Math.round(soma(v.value, (x) => x.distanciaKm)).toLocaleString('pt-BR') },
    { rotulo: 'Atraso por trânsito', valor: minutos(soma(v.value, (x) => x.atrasoTransitoMin)) },
    { rotulo: 'Perderam a vaga', valor: v.value.filter((x) => x.status === 'perdeu_vaga').length },
  ]
})

function agrupar(chave: (x: Viagem) => string) {
  const m = new Map<string, Viagem[]>()
  for (const x of v.value) m.set(chave(x), [...(m.get(chave(x)) ?? []), x])
  return [...m].map(([nome, xs]) => {
    const concl = xs.filter((x) => x.status === 'concluido')
    const chegaram = xs.filter((x) => x.chegadaPatio)
    return { nome, viagens: xs.length, concluidas: concl.length, toneladas: soma(concl, (x) => x.toneladas), pontualidade: pct(chegaram.filter(pontual).length, chegaram.length) }
  })
}
const porCliente = computed(() => agrupar((x) => x.cliente).sort((a, b) => b.viagens - a.viagens))
const porMotorista = computed(() =>
  agrupar((x) => (x.motoristaId ? x.motorista : 'Sem motorista atribuído')).sort((a, b) => (a.nome.startsWith('Sem') ? 1 : b.nome.startsWith('Sem') ? -1 : b.viagens - a.viagens)),
)
const situacao = computed(() => [
  { rotulo: 'Concluídas', valor: v.value.filter((x) => x.status === 'concluido').length },
  { rotulo: 'Em andamento', valor: v.value.filter((x) => !['concluido', 'na_fila_empresa', 'perdeu_vaga'].includes(x.status)).length },
  { rotulo: 'Sem cota', valor: v.value.filter((x) => x.status === 'na_fila_empresa').length },
  { rotulo: 'Perderam a vaga', valor: v.value.filter((x) => x.status === 'perdeu_vaga').length },
])
const comMotorista = computed(() => [
  { rotulo: 'Com motorista', valor: v.value.filter((x) => x.motoristaId).length },
  { rotulo: 'Sem motorista', valor: v.value.filter((x) => !x.motoristaId).length },
])
const hoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const imprimir = () => window.print()
</script>

<template>
  <PaginaTransp titulo="Relatório do dia">
    <template #sub>{{ sessao.usuario?.organizacao?.nome }} · {{ hoje }}<span v-if="dados.agora"> · operação às {{ hora(dados.agora) }}</span></template>
    <template #acoes>
      <button type="button" class="tp-botao" :disabled="carregando" @click="imprimir">Imprimir ou salvar PDF</button>
    </template>

    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
    <p class="tp-nota">A simulação recomeça todo dia, então o relatório cobre o dia de hoje.</p>

    <dl class="tp-grade metricas">
      <div v-for="r in resumo" :key="r.rotulo" class="tp-metrica"><dt>{{ r.rotulo }}</dt><dd class="valor">{{ carregando ? '…' : r.valor }}</dd></div>
    </dl>

    <div class="tp-grade g2">
      <figure class="tp-cartao">
        <figcaption><h3>Situação das viagens</h3></figcaption>
        <GraficoRosca :partes="situacao" centro="viagens" />
      </figure>
      <figure class="tp-cartao">
        <figcaption><h3>Motorista atribuído</h3></figcaption>
        <GraficoRosca :partes="comMotorista" centro="viagens" />
      </figure>
    </div>

    <div class="tp-grade g2">
      <section class="tp-secao" aria-labelledby="t-cli">
        <h2 id="t-cli">Por cliente</h2>
        <div class="tp-tabela">
          <table>
            <thead><tr><th>Cliente</th><th>Viagens</th><th>Concluídas</th><th>Toneladas</th><th>No horário</th></tr></thead>
            <tbody>
              <tr v-for="c in porCliente" :key="c.nome">
                <td>{{ c.nome }}</td><td class="tp-num">{{ c.viagens }}</td><td class="tp-num">{{ c.concluidas }}</td>
                <td class="tp-num">{{ c.toneladas.toLocaleString('pt-BR') }}</td><td class="tp-num">{{ c.pontualidade }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <section class="tp-secao" aria-labelledby="t-mot">
        <h2 id="t-mot">Por motorista</h2>
        <div class="tp-tabela">
          <table>
            <thead><tr><th>Motorista</th><th>Viagens</th><th>Concluídas</th><th>Toneladas</th><th>No horário</th></tr></thead>
            <tbody>
              <tr v-for="m in porMotorista" :key="m.nome">
                <td :class="{ 'tp-fraco': m.nome.startsWith('Sem') }">{{ m.nome }}</td><td class="tp-num">{{ m.viagens }}</td><td class="tp-num">{{ m.concluidas }}</td>
                <td class="tp-num">{{ m.toneladas.toLocaleString('pt-BR') }}</td><td class="tp-num">{{ m.pontualidade }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </PaginaTransp>
</template>

<style scoped>
.valor {
  font-size: 24px;
}
</style>
