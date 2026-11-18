<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { api, type Veiculo } from '../../api'
import { podeGerir, useSessao } from '../../stores/sessao'
import { useAtualizar } from './atualizar'

// Perfil da transportadora: dados aprovados pelo porto, contato editável e frota.
type Perfil = { nome: string; documento: string; email: string; telefone: string; dados: { rntrc?: string; cidade?: string }; criadoEm: string }
const { dados, erro, atualizar } = useAtualizar(
  async () => {
    const [perfil, frota] = await Promise.all([api.get<Perfil>('/transportadora/perfil'), api.get<Veiculo[]>('/transportadora/frota')])
    return { perfil, frota }
  },
  { perfil: null as Perfil | null, frota: [] as Veiculo[] },
)
const sessao = useSessao()
const gere = computed(() => podeGerir(sessao.usuario))
const p = computed(() => dados.value.perfil)

const editando = ref(false)
const contato = reactive({ email: '', telefone: '', cidade: '' })
watch(p, (v) => v && !editando.value && Object.assign(contato, { email: v.email, telefone: v.telefone, cidade: v.dados.cidade ?? '' }), { immediate: true })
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
const salvarContato = () =>
  acao(async () => {
    await api.patch('/transportadora/perfil', contato)
    editando.value = false
  }, 'Contato atualizado.')
const addVeiculo = () =>
  acao(async () => {
    await api.post('/transportadora/frota', veiculo)
    veiculo.placa = ''
  }, 'Veículo cadastrado.')
const apagarVeiculo = (v: Veiculo) => confirm(`Apagar o veículo ${v.placa}?`) && acao(() => api.del(`/transportadora/frota/${v.id}`), `Veículo ${v.placa} apagado.`)
const capacidadeTotal = computed(() => dados.value.frota.reduce((s, v) => s + v.capacidadeToneladas, 0))
</script>

<template>
  <main class="pagina-simples larga">
    <h1>Perfil</h1>
    <p v-if="erro" role="alert" class="erro">{{ erro }}</p>
    <p v-if="msg" role="status">{{ msg }}</p>
    <p v-if="falha" role="alert" class="erro">{{ falha }}</p>

    <template v-if="p">
      <h2>Dados da empresa</h2>
      <dl class="dados">
        <div><dt>Razão social</dt><dd>{{ p.nome }}</dd></div>
        <div><dt>CNPJ</dt><dd>{{ p.documento }}</dd></div>
        <div><dt>RNTRC (ANTT)</dt><dd>{{ p.dados.rntrc ?? '—' }}</dd></div>
        <div><dt>Cliente desde</dt><dd>{{ new Date(p.criadoEm).toLocaleDateString('pt-BR') }}</dd></div>
      </dl>

      <h2>Contato</h2>
      <form v-if="editando" @submit.prevent="salvarContato">
        <label>Email de contato <input v-model="contato.email" type="email" required /></label>
        <label>Telefone <input v-model="contato.telefone" type="tel" maxlength="30" /></label>
        <label>Cidade <input v-model="contato.cidade" required maxlength="120" /></label>
        <p><button>Salvar</button><button type="button" class="secundario" @click="editando = false">Cancelar</button></p>
      </form>
      <template v-else>
        <dl class="dados">
          <div><dt>Email</dt><dd>{{ p.email }}</dd></div>
          <div><dt>Telefone</dt><dd>{{ p.telefone || '—' }}</dd></div>
          <div><dt>Cidade</dt><dd>{{ p.dados.cidade ?? '—' }}</dd></div>
        </dl>
        <p v-if="gere"><button type="button" @click="editando = true">Editar contato</button></p>
      </template>
      <p class="legenda">O login continua sendo o email com que a transportadora foi aprovada. Para trocar a senha, use Configurações no menu da sua conta.</p>

      <h2>Frota ({{ dados.frota.length }} veículos · {{ capacidadeTotal.toLocaleString('pt-BR') }} t)</h2>
      <p class="legenda">Por enquanto a frota fica só cadastrada: a simulação do dia ainda usa os caminhões de demonstração.</p>
      <p v-if="!dados.frota.length">Nenhum veículo cadastrado.</p>
      <table v-else>
        <thead>
          <tr><th>Placa</th><th>Tipo</th><th>Capacidade</th><th v-if="gere"><span class="sr-only">Ações</span></th></tr>
        </thead>
        <tbody>
          <tr v-for="v in dados.frota" :key="v.id">
            <td class="num">{{ v.placa }}</td>
            <td>{{ v.tipo }}</td>
            <td class="num">{{ v.capacidadeToneladas }} t</td>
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
    </template>
  </main>
</template>

<style scoped>
.legenda {
  color: var(--color-tinta-2);
  font-size: 14px;
}
.dados {
  display: grid;
  gap: 8px;
}
.dados div {
  display: grid;
  grid-template-columns: 130px 1fr;
  gap: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--color-borda);
}
.dados dt {
  color: var(--color-tinta-2);
}
.dados dd {
  margin: 0;
  word-break: break-word;
}
.pagina-simples .secundario {
  background: var(--color-fundo-3);
  color: var(--color-tinta);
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
