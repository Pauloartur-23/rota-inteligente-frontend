<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { api, type Veiculo, type Viagem, type Viagens } from '../../api'
import { ETAPAS, hora, STATUS } from '../../status'
import { podeGerir, useSessao } from '../../stores/sessao'
import { useAtualizar } from './atualizar'

// Transportes: os caminhões da transportadora na operação de hoje (onde está cada um) e a frota cadastrada.
const { dados, erro, atualizar } = useAtualizar(
  async () => {
    const [v, frota] = await Promise.all([api.get<Viagens>('/transportadora/viagens'), api.get<Veiculo[]>('/transportadora/frota')])
    return { ...v, frota }
  },
  { agora: '', viagens: [] as Viagem[], frota: [] as Veiculo[] },
)
const sessao = useSessao()
const gere = computed(() => podeGerir(sessao.usuario))

const etapa = ref<string>('')
const busca = ref('')
const etapaDe = (v: Viagem) => ETAPAS.find((e) => (e.status as readonly string[]).includes(v.status))
const contagem = computed(() => Object.fromEntries(ETAPAS.map((e) => [e.id, dados.value.viagens.filter((v) => etapaDe(v)?.id === e.id).length])))
const caminhoes = computed(() => {
  const q = busca.value.trim().toLowerCase()
  return dados.value.viagens.filter(
    (v) => (!etapa.value || etapaDe(v)?.id === etapa.value) && (!q || [v.placa, v.motorista, v.cliente, v.origem].some((s) => s.toLowerCase().includes(q))),
  )
})
const capacidade = computed(() => dados.value.viagens.reduce((s, v) => s + v.capacidadeToneladas, 0))
/** Onde o caminhão está, em uma linha. */
function onde(v: Viagem) {
  switch (etapaDe(v)?.id) {
    case 'origem':
      return v.status === 'liberado' ? `Em ${v.origem}, sai às ${hora(v.saidaSugerida)}` : `Em ${v.origem}, sem cota hoje`
    case 'estrada':
      return v.status === 'perdeu_vaga' ? 'Perdeu a janela' : `Na estrada, chega ${hora(v.chegadaPrevista)}`
    case 'porto':
      return `No porto desde ${hora(v.chegadaPatio)}`
    default:
      return `Viagem concluída às ${hora(v.statusDesde)}`
  }
}

// Frota cadastrada (fica guardada; a simulação ainda usa os caminhões de demonstração)
const veiculo = reactive({ placa: '', tipo: 'Carreta graneleira', capacidadeToneladas: 37 })
const msg = ref('')
const falha = ref('')
async function acao(fn: () => Promise<unknown>, ok: string) {
  msg.value = falha.value = ''
  try {
    await fn()
    msg.value = ok
    await atualizar()
  } catch (e) {
    falha.value = (e as Error).message
  }
}
const addVeiculo = () =>
  acao(async () => {
    await api.post('/transportadora/frota', veiculo)
    veiculo.placa = ''
  }, 'Veículo cadastrado.')
const apagarVeiculo = (v: Veiculo) => confirm(`Apagar o veículo ${v.placa}?`) && acao(() => api.del(`/transportadora/frota/${v.id}`), `Veículo ${v.placa} apagado.`)
const capacidadeFrota = computed(() => dados.value.frota.reduce((s, v) => s + v.capacidadeToneladas, 0))
</script>

<template>
  <main class="pagina-simples larga transportes">
    <h1>Transportes</h1>
    <p v-if="erro" role="alert" class="erro">{{ erro }}</p>

    <h2>Caminhões na operação hoje ({{ dados.viagens.length }} · {{ capacidade.toLocaleString('pt-BR') }} t de capacidade)</h2>
    <div class="etapas" role="group" aria-label="Filtrar por etapa">
      <button type="button" class="chip" :aria-pressed="!etapa" @click="etapa = ''">Todos {{ dados.viagens.length }}</button>
      <button v-for="e in ETAPAS" :key="e.id" type="button" class="chip" :aria-pressed="etapa === e.id" @click="etapa = etapa === e.id ? '' : e.id">
        {{ e.rotulo }} {{ contagem[e.id] }}
      </button>
    </div>
    <label>Buscar <input v-model="busca" type="search" placeholder="Placa, motorista, cliente, cidade…" /></label>
    <table v-if="caminhoes.length">
      <thead>
        <tr><th>Placa</th><th>Status</th><th>Onde está</th><th>Motorista</th><th>Cliente</th><th>Capacidade</th><th>Rota</th></tr>
      </thead>
      <tbody>
        <tr v-for="v in caminhoes" :key="v.id">
          <td class="num">{{ v.placa }}</td>
          <td><span class="ponto" :style="{ background: STATUS[v.status].cor }" aria-hidden="true" />{{ STATUS[v.status].rotulo }}</td>
          <td>{{ onde(v) }}</td>
          <td>{{ v.motorista }}<span v-if="!v.motoristaId" class="sem"> (não atribuído)</span></td>
          <td>{{ v.cliente }}</td>
          <td class="num">{{ v.capacidadeToneladas }} t</td>
          <td class="num">{{ v.distanciaKm ? `${Math.round(v.distanciaKm)} km` : '—' }}</td>
        </tr>
      </tbody>
    </table>
    <p v-else>Nenhum caminhão nesta etapa.</p>

    <h2>Frota cadastrada ({{ dados.frota.length }} veículos · {{ capacidadeFrota.toLocaleString('pt-BR') }} t)</h2>
    <p class="legenda">Por enquanto a frota fica só cadastrada: a simulação do dia ainda usa os caminhões de demonstração.</p>
    <p v-if="msg" role="status">{{ msg }}</p>
    <p v-if="falha" role="alert" class="erro">{{ falha }}</p>
    <p v-if="!dados.frota.length">Nenhum veículo cadastrado.</p>
    <table v-else>
      <thead>
        <tr><th>Placa</th><th>Tipo</th><th>Capacidade</th><th>Cadastrado em</th><th v-if="gere"><span class="sr-only">Ações</span></th></tr>
      </thead>
      <tbody>
        <tr v-for="v in dados.frota" :key="v.id">
          <td class="num">{{ v.placa }}</td>
          <td>{{ v.tipo }}</td>
          <td class="num">{{ v.capacidadeToneladas }} t</td>
          <td class="num">{{ new Date(v.criadoEm).toLocaleDateString('pt-BR') }}</td>
          <td v-if="gere"><button type="button" class="apagar" :aria-label="`Apagar o veículo ${v.placa}`" @click="apagarVeiculo(v)">Apagar</button></td>
        </tr>
      </tbody>
    </table>
    <form v-if="gere" class="frota" @submit.prevent="addVeiculo">
      <label>Placa <input v-model="veiculo.placa" required placeholder="ABC1D23" maxlength="8" autocapitalize="characters" /></label>
      <label>
        Tipo
        <select v-model="veiculo.tipo">
          <option>Carreta graneleira</option>
          <option>Bitrem graneleiro</option>
          <option>Rodotrem</option>
          <option>Caminhão truck</option>
        </select>
      </label>
      <label>Capacidade (t) <input v-model.number="veiculo.capacidadeToneladas" type="number" min="1" max="100" step="0.5" required /></label>
      <button>Cadastrar veículo</button>
    </form>
  </main>
</template>

<style scoped>
.pagina-simples.transportes > * {
  max-width: 1100px;
}
.legenda {
  color: var(--color-tinta-2);
  font-size: 14px;
}
.etapas {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.pagina-simples .chip {
  height: 36px;
  margin: 0;
  border-radius: 999px;
  background: var(--color-fundo-3);
  color: var(--color-tinta);
}
.pagina-simples .chip[aria-pressed='true'] {
  background: var(--color-tinta);
  color: #fff;
}
td {
  white-space: nowrap;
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
.pagina-simples .apagar {
  height: 32px;
  background: var(--color-perigo-fundo);
  color: var(--color-perigo);
}
.frota {
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  align-items: end;
}
</style>
