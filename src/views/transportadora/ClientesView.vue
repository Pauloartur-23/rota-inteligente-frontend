<script setup lang="ts">
import { computed, ref } from 'vue'
import { api, type Viagem, type Viagens } from '../../api'
import { hora } from '../../status'
import PaginaTransp from './PaginaTransp.vue'
import SeloStatus from './SeloStatus.vue'
import { useAtualizar } from './atualizar'

// Clientes: as empresas donas da carga que a transportadora atende hoje, com viagens e toneladas de cada uma.
const { dados, erro, carregando } = useAtualizar(() => api.get<Viagens>('/transportadora/viagens'), { agora: '', viagens: [] as Viagem[] })

const TIPO: Record<string, string> = { exportador: 'Exportador', importador: 'Importador', cooperativa: 'Cooperativa' }
const pontual = (v: Viagem) => !!v.chegadaPatio && !!v.janelaFim && v.chegadaPatio <= v.janelaFim
const tons = (vs: Viagem[]) => vs.reduce((s, v) => s + v.toneladas, 0)
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)

const clientes = computed(() => {
  const m = new Map<number, Viagem[]>()
  for (const v of dados.value.viagens) m.set(v.clienteId, [...(m.get(v.clienteId) ?? []), v])
  return [...m.values()]
    .map((vs) => {
      const concluidas = vs.filter((v) => v.status === 'concluido')
      const chegaram = vs.filter((v) => v.chegadaPatio)
      return {
        id: vs[0].clienteId,
        nome: vs[0].cliente,
        tipo: TIPO[vs[0].clienteTipo] ?? vs[0].clienteTipo,
        cidade: vs[0].clienteCidade,
        viagens: vs,
        andamento: vs.filter((v) => !['concluido', 'na_fila_empresa', 'perdeu_vaga'].includes(v.status)).length,
        concluidas: concluidas.length,
        toneladas: tons(vs),
        entregues: tons(concluidas),
        navios: [...new Set(vs.map((v) => v.navio && `${v.navio.nome} (${v.navio.tipoOperacao === 'exportacao' ? 'exportação' : 'importação'} de ${v.navio.produto.toLowerCase()})`).filter(Boolean))],
        pontualidade: chegaram.length ? `${chegaram.filter(pontual).length}/${chegaram.length}` : '—',
      }
    })
    .sort((a, b) => b.toneladas - a.toneladas)
})
const aberto = ref<number | null>(null)
</script>

<template>
  <PaginaTransp titulo="Clientes" :sub="`${clientes.length} empresas donas da carga atendidas hoje`">
    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
    <p v-else-if="carregando" class="tp-nota">Carregando…</p>
    <p v-else-if="!clientes.length" class="tp-vazio">Nenhum cliente com viagens hoje.</p>

    <ul class="tp-grade g2 cartoes">
      <li v-for="c in clientes" :key="c.id" class="tp-cartao">
        <div class="cabeca">
          <h2>{{ c.nome }}</h2>
          <span class="tp-selo neutro">{{ c.tipo }} · {{ c.cidade }}</span>
        </div>
        <dl class="numeros">
          <div><dt>Viagens</dt><dd>{{ c.viagens.length }}</dd></div>
          <div><dt>Em andamento</dt><dd>{{ c.andamento }}</dd></div>
          <div><dt>Concluídas</dt><dd>{{ c.concluidas }}</dd></div>
          <div><dt>Pontuais</dt><dd>{{ c.pontualidade }}</dd></div>
        </dl>
        <div class="progresso">
          <p>
            <strong class="tp-num">{{ pct(c.entregues, c.toneladas) }}%</strong> entregue
            <span class="tp-fraco tp-num">· {{ c.entregues.toLocaleString('pt-BR') }} de {{ c.toneladas.toLocaleString('pt-BR') }} t</span>
          </p>
          <span class="tp-trilho" role="progressbar" :aria-valuenow="pct(c.entregues, c.toneladas)" aria-valuemin="0" aria-valuemax="100" :aria-label="`Toneladas entregues para ${c.nome}`">
            <div :style="{ width: `${pct(c.entregues, c.toneladas)}%` }" />
          </span>
        </div>
        <p class="tp-nota">Navios: {{ c.navios.join(', ') || '—' }}</p>
        <button type="button" class="tp-link" :aria-expanded="aberto === c.id" @click="aberto = aberto === c.id ? null : c.id">
          {{ aberto === c.id ? 'Esconder viagens' : `Ver as ${c.viagens.length} viagens` }}
        </button>
        <div v-if="aberto === c.id" class="tp-tabela">
          <table>
            <thead>
              <tr><th>Placa</th><th>Status</th><th>Motorista</th><th>Saída</th><th>Janela</th></tr>
            </thead>
            <tbody>
              <tr v-for="v in c.viagens" :key="v.id">
                <td class="tp-mono">{{ v.placa }}</td>
                <td><SeloStatus :status="v.status" /></td>
                <td :class="{ 'tp-fraco': !v.motoristaId }">{{ v.motoristaId ? v.motorista : 'Sem motorista' }}</td>
                <td class="tp-num">{{ hora(v.saidaSugerida) }}</td>
                <td class="tp-num">{{ v.janelaInicio ? `${hora(v.janelaInicio)}–${hora(v.janelaFim)}` : '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </li>
    </ul>
  </PaginaTransp>
</template>

<style scoped>
.cartoes {
  margin: 0;
  padding: 0;
  list-style: none;
}
.cabeca {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.cabeca h2 {
  margin: 0;
  font-size: 18px;
}
.numeros {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin: 0;
}
.numeros dt {
  color: var(--color-tinta-2);
  font-size: 12px;
}
.numeros dd {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.progresso {
  display: grid;
  gap: 6px;
}
.progresso p {
  margin: 0;
}
.tp-link {
  justify-self: start;
}
</style>
