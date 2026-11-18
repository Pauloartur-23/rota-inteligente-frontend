<script setup lang="ts">
import { computed, ref } from 'vue'
import { api, type Membro, type Viagem, type Viagens } from '../../api'
import { hora, minutos, ORDEM_STATUS, STATUS } from '../../status'
import PaginaTransp from './PaginaTransp.vue'
import RotaMini from './RotaMini.vue'
import SeloStatus from './SeloStatus.vue'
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
const blocos = computed(() => {
  if (!agrupar.value) return [{ titulo: '', lista: filtradas.value, total: 0, entregue: 0 }]
  const m = new Map<string, Viagem[]>()
  for (const v of filtradas.value) {
    const k = v.navio ? `${v.navio.nome} · ${opLabel(v)} de ${v.navio.produto.toLowerCase()}` : 'Sem navio'
    m.set(k, [...(m.get(k) ?? []), v])
  }
  return [...m].map(([titulo, lista]) => ({
    titulo,
    lista,
    total: lista.reduce((s, v) => s + v.toneladas, 0),
    entregue: lista.filter((v) => v.status === 'concluido').reduce((s, v) => s + v.toneladas, 0),
  }))
})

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
    { rotulo: v.status === 'concluido' ? 'Concluiu a descarga' : `Agora: ${STATUS[v.status].rotulo.toLowerCase()}`, hora: v.statusDesde },
  ]
})
</script>

<template>
  <PaginaTransp titulo="Importações e exportações">
    <template #sub>{{ carregando ? 'Carregando…' : `${filtradas.length} de ${viagens.length} viagens · clique numa linha para ver os detalhes` }}</template>
    <template #acoes>
      <button type="button" class="tp-botao" :disabled="!filtradas.length" @click="exportar">Baixar planilha</button>
    </template>

    <form class="tp-form" role="search" @submit.prevent>
      <label class="tp-campo">Buscar <input v-model="busca" type="search" placeholder="Placa, motorista, cliente, navio…" /></label>
      <label class="tp-campo">
        Operação
        <select v-model="operacao">
          <option value="">Todas</option>
          <option value="exportacao">Exportação</option>
          <option value="importacao">Importação</option>
        </select>
      </label>
      <label class="tp-campo">
        Status
        <select v-model="status">
          <option value="">Todos</option>
          <option v-for="s in ORDEM_STATUS" :key="s" :value="s">{{ STATUS[s].rotulo }}</option>
        </select>
      </label>
      <label class="tp-checar"><input v-model="agrupar" type="checkbox" /> Agrupar por navio</label>
    </form>

    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
    <p v-else-if="!carregando && !filtradas.length" class="tp-vazio">Nenhuma viagem com esses filtros.</p>

    <div v-if="filtradas.length" class="tp-tabela">
      <table>
        <thead>
          <tr>
            <th>Placa</th><th>Status</th><th>Operação</th><th>Navio</th><th>Cliente</th><th>Motorista</th><th>Origem</th>
            <th>Saída</th><th>Janela</th><th>Chegada prevista</th><th>Ton.</th>
          </tr>
        </thead>
        <tbody v-for="g in blocos" :key="g.titulo">
          <tr v-if="g.titulo" class="grupo">
            <td colspan="11">
              {{ g.titulo }}
              <small>{{ g.lista.length }} viagens · {{ g.entregue.toLocaleString('pt-BR') }} t entregues de {{ g.total.toLocaleString('pt-BR') }} t</small>
            </td>
          </tr>
          <tr v-for="v in g.lista" :key="v.id" class="clicavel" tabindex="0" :aria-label="`Detalhes da viagem ${v.placa}`" @click="abrir(v)" @keydown.enter="abrir(v)">
            <td class="tp-mono">{{ v.placa }}</td>
            <td><SeloStatus :status="v.status" /></td>
            <td>{{ opLabel(v) }}</td>
            <td>{{ v.navio ? `${v.navio.nome} · ${v.navio.produto}` : '—' }}</td>
            <td>{{ v.cliente }}</td>
            <td :class="{ 'tp-fraco': !v.motoristaId }">{{ v.motoristaId ? v.motorista : 'Sem motorista' }}</td>
            <td>{{ v.origem }}</td>
            <td class="tp-num">{{ hora(v.saidaSugerida) }}</td>
            <td class="tp-num">{{ v.janelaInicio ? `${hora(v.janelaInicio)}–${hora(v.janelaFim)}` : '—' }}</td>
            <td class="tp-num">{{ hora(v.chegadaPrevista) }}</td>
            <td class="tp-num">{{ v.toneladas }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <dialog ref="dialogo" class="tp-dialogo" aria-labelledby="t-viagem" @close="aberta = null">
      <div v-if="aberta" class="corpo">
        <header class="topo">
          <div>
            <h2 id="t-viagem">Viagem <span class="tp-mono">{{ aberta.placa }}</span></h2>
            <p class="tp-nota">{{ opLabel(aberta) }} de {{ aberta.navio?.produto?.toLowerCase() }} · {{ aberta.navio?.nome }} · {{ aberta.cliente }}</p>
          </div>
          <button type="button" class="tp-botao tp-botao-icone peq" aria-label="Fechar" @click="dialogo?.close()">✕</button>
        </header>
        <SeloStatus :status="aberta.status" class="selo" />
        <RotaMini v-if="rota" :polyline="rota.polyline" :trechos="rota.trechos" :posicao="rota.posicao" />
        <p v-else class="tp-nota">Carregando rota…</p>
        <p class="tp-nota">
          {{ aberta.origem }} → pátio de triagem<span v-if="aberta.distanciaKm"> · {{ Math.round(aberta.distanciaKm) }} km</span>
          <span v-if="aberta.tempoComTransitoMin"> · {{ minutos(aberta.tempoComTransitoMin) }}</span>
          <span v-if="aberta.atrasoTransitoMin"> · {{ minutos(aberta.atrasoTransitoMin) }} de atraso por trânsito</span>
        </p>
        <ol class="linha-tempo">
          <li v-for="e in etapas" :key="e.rotulo" :class="{ feito: e.hora }">
            <strong class="tp-num">{{ hora(e.hora) }}</strong> {{ e.rotulo }}
          </li>
        </ol>
        <dl class="tp-dados">
          <div><dt>Janela no terminal</dt><dd class="tp-num">{{ aberta.janelaInicio ? `${hora(aberta.janelaInicio)}–${hora(aberta.janelaFim)}` : 'Sem cota hoje' }}</dd></div>
          <div><dt>Carga</dt><dd class="tp-num">{{ aberta.toneladas }} t</dd></div>
        </dl>
        <form class="tp-form atribuir" @submit.prevent="atribuir">
          <label class="tp-campo">
            Motorista
            <select v-model="escolhido">
              <option :value="null">Sem motorista</option>
              <option v-for="m in dados.motoristas" :key="m.id" :value="m.id">
                {{ m.nome }}{{ m.caminhao && m.caminhao.id !== aberta.id ? ` (hoje no ${m.caminhao.placa})` : '' }}
              </option>
            </select>
          </label>
          <button class="tp-botao">Salvar motorista</button>
        </form>
        <p v-if="!dados.motoristas.length" class="tp-nota">Cadastre motoristas na página Motoristas para atribuir.</p>
        <p v-if="msg" role="status" class="tp-aviso">{{ msg }}</p>
      </div>
    </dialog>
  </PaginaTransp>
</template>

<style scoped>
.topo {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.topo h2 {
  margin: 0 0 2px;
  font-size: 20px;
}
.fechar {
  width: 40px;
  padding: 0;
}
.selo {
  justify-self: start;
}
.linha-tempo {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.linha-tempo li {
  position: relative;
  padding-left: 22px;
  color: var(--color-tinta-3);
}
.linha-tempo li::before {
  content: '';
  position: absolute;
  top: 5px;
  left: 0;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1.5px var(--color-tinta-3);
}
.linha-tempo li.feito {
  color: var(--color-tinta);
}
.linha-tempo li.feito::before {
  background: var(--color-tinta);
  box-shadow: none;
}
.atribuir {
  grid-template-columns: 1fr auto;
}
</style>
