<script setup lang="ts">
import { computed, ref } from 'vue'
import { api, type Viagem, type Viagens } from '../../api'
import { hora, STATUS } from '../../status'
import { useAtualizar } from './atualizar'

// Clientes: as empresas donas da carga que a transportadora atende hoje, com viagens e toneladas de cada uma.
const { dados, erro, carregando } = useAtualizar(() => api.get<Viagens>('/transportadora/viagens'), { agora: '', viagens: [] as Viagem[] })

const TIPO: Record<string, string> = { exportador: 'Exportador', importador: 'Importador', cooperativa: 'Cooperativa' }
const pontual = (v: Viagem) => !!v.chegadaPatio && !!v.janelaFim && v.chegadaPatio <= v.janelaFim
const tons = (vs: Viagem[]) => vs.reduce((s, v) => s + v.toneladas, 0)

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
        pontualidade: chegaram.length ? `${chegaram.filter(pontual).length} de ${chegaram.length}` : '—',
      }
    })
    .sort((a, b) => b.toneladas - a.toneladas)
})
const aberto = ref<number | null>(null)
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
</script>

<template>
  <main class="pagina-simples larga">
    <h1>Clientes</h1>
    <p class="legenda">Empresas donas da carga que a transportadora atende hoje.</p>
    <p v-if="erro" role="alert" class="erro">{{ erro }}</p>
    <p v-else-if="carregando">Carregando…</p>
    <p v-else-if="!clientes.length">Nenhum cliente com viagens hoje.</p>

    <ul class="cartoes">
      <li v-for="c in clientes" :key="c.id">
        <div class="cabeca">
          <h2>{{ c.nome }}</h2>
          <span class="selo">{{ c.tipo }} · {{ c.cidade }}</span>
        </div>
        <dl class="numeros">
          <div><dt>Viagens hoje</dt><dd class="num">{{ c.viagens.length }}</dd></div>
          <div><dt>Em andamento</dt><dd class="num">{{ c.andamento }}</dd></div>
          <div><dt>Concluídas</dt><dd class="num">{{ c.concluidas }}</dd></div>
          <div><dt>Pontuais</dt><dd class="num">{{ c.pontualidade }}</dd></div>
        </dl>
        <p class="rotulo-barra">{{ c.entregues.toLocaleString('pt-BR') }} t entregues de {{ c.toneladas.toLocaleString('pt-BR') }} t ({{ pct(c.entregues, c.toneladas) }}%)</p>
        <div class="barra" role="progressbar" :aria-valuenow="pct(c.entregues, c.toneladas)" aria-valuemin="0" aria-valuemax="100" :aria-label="`Toneladas entregues para ${c.nome}`">
          <div :style="{ width: `${pct(c.entregues, c.toneladas)}%` }" />
        </div>
        <p class="legenda">Navios: {{ c.navios.join(', ') || '—' }}</p>
        <button type="button" class="link" :aria-expanded="aberto === c.id" @click="aberto = aberto === c.id ? null : c.id">
          {{ aberto === c.id ? 'Esconder viagens' : 'Ver viagens' }}
        </button>
        <table v-if="aberto === c.id">
          <thead>
            <tr><th>Placa</th><th>Motorista</th><th>Status</th><th>Saída</th><th>Janela</th></tr>
          </thead>
          <tbody>
            <tr v-for="v in c.viagens" :key="v.id">
              <td class="num">{{ v.placa }}</td>
              <td>{{ v.motorista }}</td>
              <td><span class="ponto" :style="{ background: STATUS[v.status].cor }" aria-hidden="true" />{{ STATUS[v.status].rotulo }}</td>
              <td class="num">{{ hora(v.saidaSugerida) }}</td>
              <td class="num">{{ v.janelaInicio ? `${hora(v.janelaInicio)}–${hora(v.janelaFim)}` : '—' }}</td>
            </tr>
          </tbody>
        </table>
      </li>
    </ul>
  </main>
</template>

<style scoped>
.legenda {
  color: var(--color-tinta-2);
  font-size: 14px;
}
.cartoes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr));
  gap: 12px;
  padding: 0;
  list-style: none;
}
.cartoes li {
  display: grid;
  align-content: start;
  gap: 10px;
  min-width: 0;
  padding: 16px;
  border-radius: 12px;
  background: var(--color-fundo-2);
}
.cabeca {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.cabeca h2 {
  margin: 0;
}
.selo {
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--color-fundo);
  font-size: 13px;
}
.numeros {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}
.numeros dt {
  font-size: 12px;
  color: var(--color-tinta-2);
}
.numeros dd {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
}
.rotulo-barra {
  font-size: 14px;
}
.barra {
  height: 10px;
  border-radius: 999px;
  background: var(--color-fundo-3);
}
.barra div {
  height: 100%;
  border-radius: 999px;
  background: var(--color-sucesso);
}
.pagina-simples .link {
  justify-self: start;
  height: auto;
  padding: 0;
  background: none;
  color: var(--color-tinta);
  text-decoration: underline;
}
td {
  white-space: nowrap;
}
.ponto {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 6px;
  border-radius: 50%;
}
</style>
