<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { type Atividade, api, type Membro, type SituacaoMotorista } from '../../api'
import { STATUS } from '../../status'
import { podeGerir, useSessao } from '../../stores/sessao'
import { useAtualizar } from './atualizar'

// Motoristas ou operadores: listar, ver detalhes, adicionar (acesso por email), reenviar acesso e apagar.
// O operador só vê; quem gerencia é a transportadora.
const props = defineProps<{ perfil: Membro['perfil'] }>()
const nomes = { motorista: ['Motoristas', 'motorista'], operador: ['Operadores', 'operador'] } as const
const titulo = computed(() => nomes[props.perfil][0])
const singular = computed(() => nomes[props.perfil][1])
const sessao = useSessao()
const gere = computed(() => podeGerir(sessao.usuario))

const { dados, erro: erroLista, atualizar } = useAtualizar(
  async () => {
    const [equipe, atividades] = await Promise.all([
      api.get<Membro[]>('/transportadora/equipe'),
      props.perfil === 'operador' ? api.get<Atividade[]>('/transportadora/atividades') : Promise.resolve([] as Atividade[]),
    ])
    return { equipe, atividades }
  },
  { equipe: [] as Membro[], atividades: [] as Atividade[] },
)
const lista = computed(() => dados.value.equipe.filter((m) => m.perfil === props.perfil))

const SITUACAO: Record<SituacaoMotorista, { rotulo: string; cor: string }> = {
  livre: { rotulo: 'Livre', cor: '#05944f' },
  escalado: { rotulo: 'Escalado', cor: '#276ef1' },
  em_viagem: { rotulo: 'Em viagem', cor: '#ff6937' },
  no_porto: { rotulo: 'No porto', cor: '#ffc043' },
}

// CNH: vencida ou vencendo em até 30 dias
function cnh(m: Membro) {
  const v = m.dados.cnhValidade
  if (!v) return null
  const dias = Math.ceil((+new Date(v + 'T23:59:59') - Date.now()) / 86_400_000)
  return { data: new Date(v + 'T12:00:00').toLocaleDateString('pt-BR'), aviso: dias < 0 ? 'vencida' : dias <= 30 ? `vence em ${dias} dias` : '' }
}

const novo = reactive({ nome: '', email: '', cnh: '', cnhValidade: '', telefone: '' })
const aberto = ref<number | null>(null)
const erro = ref('')
const aviso = ref('')
const ocupado = ref(false)

async function acao(fn: () => Promise<unknown>, ok: string) {
  erro.value = aviso.value = ''
  ocupado.value = true
  try {
    await fn()
    aviso.value = ok
    await atualizar()
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    ocupado.value = false
  }
}

const adicionar = () => {
  const corpo = props.perfil === 'motorista' ? { perfil: 'motorista', ...novo } : { perfil: 'operador', nome: novo.nome, email: novo.email }
  const [nome, email] = [novo.nome, novo.email]
  return acao(async () => {
    await api.post('/transportadora/equipe', corpo)
    Object.assign(novo, { nome: '', email: '', cnh: '', cnhValidade: '', telefone: '' })
  }, `${nome} cadastrado. Login e senha enviados para ${email}.`)
}
const reenviar = (m: Membro) => {
  if (!confirm(`Gerar uma senha nova para ${m.nome} e mandar para ${m.email}? A senha atual deixa de funcionar.`)) return
  return acao(() => api.post(`/transportadora/equipe/${m.id}/reenviar`), `Acesso novo enviado para ${m.email}.`)
}
const apagar = (m: Membro) => {
  if (!confirm(`Apagar ${m.nome}? O acesso deixa de funcionar e isso não pode ser desfeito.`)) return
  return acao(() => api.del(`/transportadora/equipe/${m.id}`), `${m.nome} foi apagado.`)
}
</script>

<template>
  <main class="pagina-simples larga">
    <h1>{{ titulo }}</h1>
    <p v-if="!gere" class="legenda">Você está como operador: pode ver a equipe, mas só a transportadora cadastra, reenvia acesso ou apaga.</p>
    <p v-if="aviso" role="status">{{ aviso }}</p>
    <p v-if="erro || erroLista" role="alert" class="erro">{{ erro || erroLista }}</p>

    <h2>Cadastrados ({{ lista.length }})</h2>
    <p v-if="!lista.length">Nenhum {{ singular }} cadastrado ainda.</p>
    <ul v-else class="lista">
      <li v-for="m in lista" :key="m.id">
        <div class="linha">
          <button type="button" class="link" :aria-expanded="aberto === m.id" @click="aberto = aberto === m.id ? null : m.id">{{ m.nome }}</button>
          <span v-if="perfil === 'motorista'" class="selo" :style="{ '--cor': SITUACAO[m.situacao].cor }">
            {{ SITUACAO[m.situacao].rotulo }}<template v-if="m.caminhao"> · {{ m.caminhao.placa }}</template>
          </span>
          <span v-if="cnh(m)?.aviso" class="selo alerta">CNH {{ cnh(m)!.aviso }}</span>
          <span class="email">{{ m.email }}</span>
          <span v-if="gere" class="botoes">
            <button type="button" class="secundario" :disabled="ocupado" :aria-label="`Reenviar acesso de ${m.nome}`" @click="reenviar(m)">Reenviar acesso</button>
            <button type="button" class="apagar" :disabled="ocupado" :aria-label="`Apagar ${m.nome}`" @click="apagar(m)">Apagar</button>
          </span>
        </div>
        <dl v-if="aberto === m.id" class="detalhes">
          <div><dt>Email</dt><dd>{{ m.email }}</dd></div>
          <template v-if="m.perfil === 'motorista'">
            <div><dt>CNH</dt><dd>{{ m.dados.cnh ?? '—' }}</dd></div>
            <div><dt>Validade da CNH</dt><dd>{{ cnh(m)?.data ?? 'não informada' }}<strong v-if="cnh(m)?.aviso" class="erro"> ({{ cnh(m)!.aviso }})</strong></dd></div>
            <div><dt>Telefone</dt><dd>{{ m.dados.telefone || '—' }}</dd></div>
            <div><dt>Caminhão hoje</dt><dd>{{ m.caminhao ? `${m.caminhao.placa} · ${STATUS[m.caminhao.status].rotulo}` : 'nenhum' }}</dd></div>
            <div><dt>Viagens hoje</dt><dd>{{ m.viagens }} ({{ m.concluidas }} concluídas)</dd></div>
            <div><dt>Pontualidade</dt><dd>{{ m.chegaram ? `${m.pontuais} de ${m.chegaram} chegaram dentro da janela` : 'ainda sem chegadas' }}</dd></div>
          </template>
          <div><dt>Cadastrado em</dt><dd>{{ new Date(m.criadoEm).toLocaleString('pt-BR') }}</dd></div>
        </dl>
      </li>
    </ul>

    <template v-if="gere">
      <h2>Adicionar {{ singular }}</h2>
      <form @submit.prevent="adicionar">
        <label>Nome <input v-model="novo.nome" required maxlength="120" /></label>
        <label>Email <input v-model="novo.email" type="email" required /></label>
        <template v-if="perfil === 'motorista'">
          <label>CNH <input v-model="novo.cnh" required maxlength="20" inputmode="numeric" /></label>
          <label>Validade da CNH <input v-model="novo.cnhValidade" type="date" /></label>
          <label>Telefone <input v-model="novo.telefone" type="tel" maxlength="30" /></label>
        </template>
        <button :disabled="ocupado">{{ ocupado ? 'Enviando…' : 'Cadastrar e enviar acesso' }}</button>
      </form>
    </template>

    <template v-if="perfil === 'operador'">
      <h2>O que o operador pode fazer</h2>
      <ul class="permissoes">
        <li>Ver o início, as importações e exportações, o mapa, os motoristas e os operadores</li>
        <li>Atribuir e trocar o motorista de cada viagem</li>
        <li>Não pode cadastrar, reenviar acesso ou apagar ninguém, nem mudar o perfil ou a frota</li>
      </ul>

      <h2>Registro de atividades</h2>
      <p v-if="!dados.atividades.length">Nada registrado ainda.</p>
      <ol v-else class="atividades">
        <li v-for="a in dados.atividades" :key="a.id">
          <span class="num quando">{{ new Date(a.criadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) }}</span>
          <strong>{{ a.usuarioNome }}</strong> {{ a.descricao.charAt(0).toLowerCase() + a.descricao.slice(1) }}
        </li>
      </ol>
    </template>
  </main>
</template>

<style scoped>
.legenda {
  color: var(--color-tinta-2);
  font-size: 14px;
}
.lista {
  display: grid;
  gap: 8px;
  padding: 0;
  list-style: none;
}
.lista li {
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--color-fundo-2);
}
.linha {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
}
.email {
  color: var(--color-tinta-2);
  font-size: 14px;
  word-break: break-all;
}
.selo {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--color-fundo);
  font-size: 13px;
  font-weight: 500;
}
.selo::before {
  content: '';
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--cor, var(--color-perigo));
}
.selo.alerta {
  color: var(--color-perigo);
  background: var(--color-perigo-fundo);
}
.botoes {
  display: flex;
  gap: 6px;
  margin-left: auto;
}
.pagina-simples .link {
  height: auto;
  padding: 0;
  background: none;
  color: var(--color-tinta);
  font-weight: 700;
  text-decoration: underline;
}
.pagina-simples .botoes button {
  height: 32px;
  margin: 0;
  font-size: 14px;
}
.pagina-simples .secundario {
  background: var(--color-fundo-3);
  color: var(--color-tinta);
}
.pagina-simples .apagar {
  background: var(--color-perigo-fundo);
  color: var(--color-perigo);
}
.detalhes {
  display: grid;
  gap: 4px;
  margin-top: 8px;
  font-size: 14px;
}
.detalhes div {
  display: flex;
  gap: 8px;
}
.detalhes dt {
  min-width: 130px;
  color: var(--color-tinta-2);
}
.permissoes {
  padding-left: 20px;
  list-style: disc;
  font-size: 14px;
}
.atividades {
  display: grid;
  gap: 6px;
  padding: 0;
  list-style: none;
  font-size: 14px;
}
.quando {
  color: var(--color-tinta-2);
  margin-right: 6px;
}
</style>
