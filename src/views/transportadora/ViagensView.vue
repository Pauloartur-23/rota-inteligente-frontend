<script setup lang="ts">
import { computed, ref } from 'vue'
import { api, type Viagem } from '../../api'
import { hora, ORDEM_STATUS, STATUS } from '../../status'
import { useAtualizar } from './atualizar'

// Lista completa das importações e exportações da transportadora, com busca e filtros.
const { dados: viagens, erro, carregando } = useAtualizar(() => api.get<Viagem[]>('/transportadora/viagens'), [] as Viagem[])

const busca = ref('')
const operacao = ref<'' | 'exportacao' | 'importacao'>('')
const status = ref('')

const filtradas = computed(() => {
  const q = busca.value.trim().toLowerCase()
  return viagens.value.filter(
    (v) =>
      (!operacao.value || v.navio?.tipoOperacao === operacao.value) &&
      (!status.value || v.status === status.value) &&
      (!q || [v.placa, v.motorista, v.cliente, v.origem, v.navio?.nome, v.navio?.produto].some((s) => s?.toLowerCase().includes(q))),
  )
})
const opLabel = (v: Viagem) => (!v.navio ? '—' : v.navio.tipoOperacao === 'exportacao' ? 'Exportação' : 'Importação')
</script>

<template>
  <main class="pagina-simples larga viagens">
    <h1>Importações e exportações</h1>
    <form class="filtros" role="search" @submit.prevent>
      <label>Buscar <input v-model="busca" type="search" placeholder="Placa, motorista, cliente, navio…" /></label>
      <label>
        Operação
        <select v-model="operacao">
          <option value="">Todas</option>
          <option value="exportacao">Exportação</option>
          <option value="importacao">Importação</option>
        </select>
      </label>
      <label>
        Status
        <select v-model="status">
          <option value="">Todos</option>
          <option v-for="s in ORDEM_STATUS" :key="s" :value="s">{{ STATUS[s].rotulo }}</option>
        </select>
      </label>
    </form>
    <p v-if="erro" role="alert" class="erro">{{ erro }}</p>
    <p v-else-if="carregando">Carregando…</p>
    <p v-else aria-live="polite">{{ filtradas.length }} de {{ viagens.length }} viagens</p>
    <table v-if="filtradas.length">
      <thead>
        <tr>
          <th>Operação</th><th>Navio</th><th>Produto</th><th>Cliente</th><th>Placa</th><th>Motorista</th><th>Origem</th><th>Status</th>
          <th>Saída sugerida</th><th>Janela</th><th>Chegada prevista</th><th>Ton.</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="v in filtradas" :key="v.id">
          <td>{{ opLabel(v) }}</td>
          <td>{{ v.navio?.nome ?? '—' }}</td>
          <td>{{ v.navio?.produto ?? '—' }}</td>
          <td>{{ v.cliente }}</td>
          <td class="num">{{ v.placa }}</td>
          <td>{{ v.motorista }}</td>
          <td>{{ v.origem }}</td>
          <td><span class="ponto" :style="{ background: STATUS[v.status].cor }" aria-hidden="true" />{{ STATUS[v.status].rotulo }}</td>
          <td class="num">{{ hora(v.saidaSugerida) }}</td>
          <td class="num">{{ v.janelaInicio ? `${hora(v.janelaInicio)}–${hora(v.janelaFim)}` : '—' }}</td>
          <td class="num">{{ hora(v.chegadaPrevista) }}</td>
          <td class="num">{{ v.toneladas }}</td>
        </tr>
      </tbody>
    </table>
  </main>
</template>

<style scoped>
.pagina-simples.viagens > * {
  max-width: 1280px;
}
.filtros {
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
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
