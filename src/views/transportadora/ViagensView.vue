<script setup lang="ts">
import { computed, ref } from 'vue'
import { api, type Membro, type Viagem, type Viagens } from '../../api'
import { hora, minutos, ORDEM_STATUS, STATUS } from '../../status'
import RotaMini from './RotaMini.vue'
import { useAtualizar } from './atualizar'

// Lista completa das importações e exportações: busca, filtros, agrupamento por navio, planilha e detalhes.
const { dados, erro, carregando, atualizar } = useAtualizar(
  async () => {
    const [v, equipe] = await Promise.all([api.get<Viagens>('/transportadora/viagens'), api.get<Membro[]>('/transportadora/equipe')])
    return { ...v, motoristas: equipe.filter((m) => m.perfil === 'motorista') }
  },
  { agora: '', viagens: [] as Viagem[], motoristas: [] as Membro[] },
)
const viagens = computed(() => dados.value.viagens)

const busca = ref('')
const operacao = ref<'' | 'exportacao' | 'importacao'>('')
const status = ref('')
const agrupar = ref(false)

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

// Grupos por navio, com toneladas entregues (viagens concluídas) sobre o total das viagens
const grupos = computed(() => {
  const m = new Map<string, Viagem[]>()
  for (const v of filtradas.value) {
    const k = v.navio ? `${v.navio.nome} · ${opLabel(v)} · ${v.navio.produto}` : 'Sem navio'
    m.set(k, [...(m.get(k) ?? []), v])
  }
  return [...m].map(([titulo, lista]) => ({
    titulo,
    lista,
    total: lista.reduce((s, v) => s + v.toneladas, 0),
    entregue: lista.filter((v) => v.status === 'concluido').reduce((s, v) => s + v.toneladas, 0),
  }))
})
const blocos = computed(() => (agrupar.value ? grupos.value : [{ titulo: '', lista: filtradas.value, total: 0, entregue: 0 }]))

// Planilha: CSV com ; e BOM, que o Excel em português abre direto
function exportar() {
  const cab = ['Operação', 'Navio', 'Produto', 'Cliente', 'Placa', 'Motorista', 'Origem', 'Status', 'Saída sugerida', 'Saída real', 'Janela início', 'Janela fim', 'Chegada ao pátio', 'Toneladas']
  const linhas = filtradas.value.map((v) => [
    opLabel(v), v.navio?.nome ?? '', v.navio?.produto ?? '', v.cliente, v.placa, v.motorista, v.origem, STATUS[v.status].rotulo,
    hora(v.saidaSugerida), hora(v.saidaReal), hora(v.janelaInicio), hora(v.janelaFim), hora(v.chegadaPatio), String(v.toneladas).replace('.', ','),
  ])
  const csv = [cab, ...linhas].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
  a.download = `viagens-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

// Detalhes de uma viagem (janela modal)
const dialogo = ref<HTMLDialogElement>()
const aberta = ref<Viagem | null>(null)
const rota = ref<{ polyline: [number, number][]; trechos: { i0: number; i1: number; cor: string }[]; posicao: [number, number] } | null>(null)
const escolhido = ref<number | null>(null)
const msg = ref('')
async function abrir(v: Viagem) {
  aberta.value = v
  escolhido.value = v.motoristaId
  msg.value = ''
  rota.value = null
  dialogo.value?.showModal()
  rota.value = await api.get<typeof rota.value>(`/transportadora/viagens/${v.id}/rota`).catch(() => null)
}
async function atribuir() {
  if (!aberta.value) return
  try {
    await api.post(`/transportadora/viagens/${aberta.value.id}/motorista`, { motoristaId: escolhido.value })
    msg.value = 'Motorista atualizado.'
    await atualizar()
    aberta.value = viagens.value.find((v) => v.id === aberta.value!.id) ?? aberta.value
  } catch (e) {
    msg.value = (e as Error).message
  }
}
const etapas = computed(() => {
  const v = aberta.value
  if (!v) return []
  return [
    { rotulo: 'Saída sugerida', hora: v.saidaSugerida },
    { rotulo: 'Saiu', hora: v.saidaReal },
    { rotulo: 'Chegou ao pátio', hora: v.chegadaPatio },
    { rotulo: v.status === 'concluido' ? 'Concluiu a descarga' : 'Status atual', hora: v.statusDesde, extra: STATUS[v.status].rotulo },
  ]
})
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
    <div class="acoes">
      <label class="checar"><input v-model="agrupar" type="checkbox" /> Agrupar por navio</label>
      <button type="button" :disabled="!filtradas.length" @click="exportar">Baixar planilha</button>
    </div>
    <p v-if="erro" role="alert" class="erro">{{ erro }}</p>
    <p v-else-if="carregando">Carregando…</p>
    <p v-else aria-live="polite">{{ filtradas.length }} de {{ viagens.length }} viagens. Clique numa linha para ver os detalhes.</p>

    <section v-for="g in blocos" :key="g.titulo">
      <h2 v-if="g.titulo">
        {{ g.titulo }}
        <small>{{ g.lista.length }} viagens · {{ g.entregue.toLocaleString('pt-BR') }} t entregues de {{ g.total.toLocaleString('pt-BR') }} t</small>
      </h2>
      <table v-if="g.lista.length">
        <thead>
          <tr>
            <th>Operação</th><th>Navio</th><th>Produto</th><th>Cliente</th><th>Placa</th><th>Motorista</th><th>Origem</th><th>Status</th>
            <th>Saída sugerida</th><th>Janela</th><th>Chegada prevista</th><th>Ton.</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="v in g.lista" :key="v.id" class="clicavel" tabindex="0" :aria-label="`Detalhes da viagem ${v.placa}`" @click="abrir(v)" @keydown.enter="abrir(v)">
            <td>{{ opLabel(v) }}</td>
            <td>{{ v.navio?.nome ?? '—' }}</td>
            <td>{{ v.navio?.produto ?? '—' }}</td>
            <td>{{ v.cliente }}</td>
            <td class="num">{{ v.placa }}</td>
            <td>{{ v.motorista }}<span v-if="!v.motoristaId" class="sem"> (não atribuído)</span></td>
            <td>{{ v.origem }}</td>
            <td><span class="ponto" :style="{ background: STATUS[v.status].cor }" aria-hidden="true" />{{ STATUS[v.status].rotulo }}</td>
            <td class="num">{{ hora(v.saidaSugerida) }}</td>
            <td class="num">{{ v.janelaInicio ? `${hora(v.janelaInicio)}–${hora(v.janelaFim)}` : '—' }}</td>
            <td class="num">{{ hora(v.chegadaPrevista) }}</td>
            <td class="num">{{ v.toneladas }}</td>
          </tr>
        </tbody>
      </table>
    </section>

    <dialog ref="dialogo" aria-labelledby="t-viagem" @close="aberta = null">
      <template v-if="aberta">
        <div class="topo">
          <h2 id="t-viagem">Viagem {{ aberta.placa }}</h2>
          <button type="button" class="fechar" aria-label="Fechar" @click="dialogo?.close()">✕</button>
        </div>
        <p>
          <span class="ponto" :style="{ background: STATUS[aberta.status].cor }" aria-hidden="true" />{{ STATUS[aberta.status].rotulo }} ·
          {{ opLabel(aberta) }} {{ aberta.navio?.produto }} · {{ aberta.navio?.nome }} · {{ aberta.cliente }}
        </p>
        <RotaMini v-if="rota" :polyline="rota.polyline" :trechos="rota.trechos" :posicao="rota.posicao" />
        <p v-else>Carregando rota…</p>
        <p class="legenda">
          {{ aberta.origem }} → pátio de triagem<span v-if="aberta.distanciaKm"> · {{ Math.round(aberta.distanciaKm) }} km</span>
          <span v-if="aberta.tempoComTransitoMin"> · {{ minutos(aberta.tempoComTransitoMin) }}</span>
          <span v-if="aberta.atrasoTransitoMin"> · {{ minutos(aberta.atrasoTransitoMin) }} de atraso por trânsito</span>
        </p>
        <ol class="linha-tempo">
          <li v-for="e in etapas" :key="e.rotulo" :class="{ feito: e.hora }">
            <strong class="num">{{ hora(e.hora) }}</strong> {{ e.rotulo }}<span v-if="e.extra">: {{ e.extra }}</span>
          </li>
        </ol>
        <p class="num">Janela no terminal: {{ aberta.janelaInicio ? `${hora(aberta.janelaInicio)}–${hora(aberta.janelaFim)}` : 'sem cota hoje' }}</p>
        <form class="atribuir" @submit.prevent="atribuir">
          <label>
            Motorista
            <select v-model="escolhido">
              <option :value="null">Sem motorista</option>
              <option v-for="m in dados.motoristas" :key="m.id" :value="m.id">
                {{ m.nome }}{{ m.caminhao && m.caminhao.id !== aberta.id ? ` (hoje no ${m.caminhao.placa})` : '' }}
              </option>
            </select>
          </label>
          <button>Salvar</button>
        </form>
        <p v-if="!dados.motoristas.length" class="legenda">Cadastre motoristas na página Motoristas para atribuir.</p>
        <p v-if="msg" role="status">{{ msg }}</p>
      </template>
    </dialog>
  </main>
</template>

<style scoped>
.pagina-simples.viagens > * {
  max-width: 1280px;
}
.filtros {
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
}
.acoes {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.pagina-simples .checar {
  display: flex;
  align-items: center;
  gap: 8px;
}
.pagina-simples .checar input {
  width: 18px;
  height: 18px;
}
h2 small {
  display: block;
  font-size: 14px;
  font-weight: 400;
  color: var(--color-tinta-2);
}
td {
  white-space: nowrap;
}
.clicavel {
  cursor: pointer;
}
.clicavel:hover,
.clicavel:focus-visible {
  background: var(--color-fundo-2);
}
.sem {
  color: var(--color-tinta-3);
}
.ponto {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 6px;
  border-radius: 50%;
}
dialog {
  width: min(560px, calc(100vw - 32px));
  max-height: calc(100dvh - 32px);
  padding: 20px;
  border: 0;
  border-radius: 12px;
  box-shadow: var(--shadow-flutuante);
}
dialog::backdrop {
  background: rgb(0 0 0 / 0.4);
}
dialog > * + * {
  margin-top: 12px;
}
.topo {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.topo h2 {
  margin: 0;
}
.pagina-simples .fechar {
  width: 40px;
  padding: 0;
  margin: 0;
  background: var(--color-fundo-2);
  color: var(--color-tinta);
}
.legenda {
  font-size: 14px;
  color: var(--color-tinta-2);
}
.linha-tempo {
  display: grid;
  gap: 6px;
  padding-left: 0;
  list-style: none;
  font-size: 14px;
}
.linha-tempo li {
  padding-left: 18px;
  position: relative;
  color: var(--color-tinta-3);
}
.linha-tempo li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 6px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-borda);
}
.linha-tempo li.feito {
  color: var(--color-tinta);
}
.linha-tempo li.feito::before {
  background: var(--color-sucesso);
}
.atribuir {
  grid-template-columns: 1fr auto;
  align-items: end;
}
</style>
