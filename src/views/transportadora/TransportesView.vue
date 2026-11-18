<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { api, type Veiculo, type Viagem, type Viagens } from '../../api'
import { ETAPAS, hora } from '../../status'
import { podeGerir, useSessao } from '../../stores/sessao'
import Janela from './Janela.vue'
import PaginaTransp from './PaginaTransp.vue'
import SeloStatus from './SeloStatus.vue'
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
      return `Concluída às ${hora(v.statusDesde)}`
  }
}

// Frota cadastrada (fica guardada; a simulação ainda usa os caminhões de demonstração)
const veiculo = reactive({ placa: '', tipo: 'Carreta graneleira', capacidadeToneladas: 37 })
const msg = ref('')
const falha = ref('')
const cadastrando = ref(false)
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
    cadastrando.value = false
  }, 'Veículo cadastrado.')
const apagarVeiculo = (v: Veiculo) => confirm(`Apagar o veículo ${v.placa}?`) && acao(() => api.del(`/transportadora/frota/${v.id}`), `Veículo ${v.placa} apagado.`)
const capacidadeFrota = computed(() => dados.value.frota.reduce((s, v) => s + v.capacidadeToneladas, 0))
</script>

<template>
  <PaginaTransp titulo="Transportes" :sub="`${dados.viagens.length} caminhões na operação hoje · ${capacidade.toLocaleString('pt-BR')} t de capacidade`">
    <template v-if="gere" #acoes>
      <button type="button" class="tp-botao" @click="cadastrando = true">+ Cadastrar veículo</button>
    </template>
    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>

    <section class="tp-secao" aria-labelledby="t-op">
      <h2 id="t-op">Caminhões na operação</h2>
      <div class="tp-chips" role="group" aria-label="Filtrar por etapa">
        <button type="button" class="tp-chip" :aria-pressed="!etapa" @click="etapa = ''">Todos <span class="n">{{ dados.viagens.length }}</span></button>
        <button v-for="e in ETAPAS" :key="e.id" type="button" class="tp-chip" :aria-pressed="etapa === e.id" @click="etapa = etapa === e.id ? '' : e.id">
          {{ e.rotulo }} <span class="n">{{ contagem[e.id] }}</span>
        </button>
      </div>
      <form class="tp-form" role="search" @submit.prevent>
        <label class="tp-campo">Buscar <input v-model="busca" type="search" placeholder="Placa, motorista, cliente, cidade…" /></label>
      </form>
      <div v-if="caminhoes.length" class="tp-tabela">
        <table>
          <thead>
            <tr><th>Placa</th><th>Status</th><th>Onde está</th><th>Motorista</th><th>Cliente</th><th>Capacidade</th><th>Rota</th></tr>
          </thead>
          <tbody>
            <tr v-for="v in caminhoes" :key="v.id">
              <td class="tp-mono">{{ v.placa }}</td>
              <td><SeloStatus :status="v.status" /></td>
              <td>{{ onde(v) }}</td>
              <td :class="{ 'tp-fraco': !v.motoristaId }">{{ v.motoristaId ? v.motorista : 'Sem motorista' }}</td>
              <td>{{ v.cliente }}</td>
              <td class="tp-num">{{ v.capacidadeToneladas }} t</td>
              <td class="tp-num">{{ v.distanciaKm ? `${Math.round(v.distanciaKm)} km` : '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="tp-vazio">Nenhum caminhão nesta etapa.</p>
    </section>

    <section class="tp-secao" aria-labelledby="t-frota">
      <h2 id="t-frota">Frota cadastrada <small>{{ dados.frota.length }} veículos · {{ capacidadeFrota.toLocaleString('pt-BR') }} t</small></h2>
      <p class="tp-nota">Por enquanto a frota fica só cadastrada: a simulação do dia ainda usa os caminhões de demonstração.</p>
      <p v-if="msg" role="status" class="tp-aviso">{{ msg }}</p>
      <p v-if="falha && !cadastrando" role="alert" class="tp-erro">{{ falha }}</p>
      <div v-if="!dados.frota.length" class="tp-vazio">
        <p>Nenhum veículo cadastrado.</p>
        <button v-if="gere" type="button" class="tp-botao" @click="cadastrando = true">+ Cadastrar o primeiro</button>
      </div>
      <div v-else class="tp-tabela">
        <table>
          <thead>
            <tr><th>Placa</th><th>Tipo</th><th>Capacidade</th><th>Cadastrado em</th><th v-if="gere"><span class="sr-only">Ações</span></th></tr>
          </thead>
          <tbody>
            <tr v-for="v in dados.frota" :key="v.id">
              <td class="tp-mono">{{ v.placa }}</td>
              <td>{{ v.tipo }}</td>
              <td class="tp-num">{{ v.capacidadeToneladas }} t</td>
              <td class="tp-num">{{ new Date(v.criadoEm).toLocaleDateString('pt-BR') }}</td>
              <td v-if="gere" class="direita">
                <button type="button" class="tp-botao-linha peq" :aria-label="`Apagar o veículo ${v.placa}`" @click="apagarVeiculo(v)">Apagar</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <Janela v-model="cadastrando" titulo="Cadastrar veículo" sub="Placa no padrão antigo (ABC1234) ou Mercosul (ABC1D23).">
        <form class="tp-form coluna" @submit.prevent="addVeiculo">
          <label class="tp-campo">Placa <input v-model="veiculo.placa" required placeholder="ABC1D23" maxlength="8" autocapitalize="characters" /></label>
          <label class="tp-campo">
            Tipo
            <select v-model="veiculo.tipo">
              <option>Carreta graneleira</option>
              <option>Bitrem graneleiro</option>
              <option>Rodotrem</option>
              <option>Caminhão truck</option>
            </select>
          </label>
          <label class="tp-campo">Capacidade (t) <input v-model.number="veiculo.capacidadeToneladas" type="number" min="1" max="100" step="0.5" required /></label>
          <p v-if="falha" role="alert" class="tp-erro">{{ falha }}</p>
          <div><button class="tp-botao">Cadastrar veículo</button></div>
        </form>
      </Janela>
    </section>
  </PaginaTransp>
</template>

<style scoped>
.direita {
  text-align: right;
}
</style>
