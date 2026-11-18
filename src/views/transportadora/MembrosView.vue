<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { type Atividade, api, type Membro, type SituacaoMotorista } from '../../api'
import { STATUS } from '../../status'
import { podeGerir, useSessao } from '../../stores/sessao'
import Janela from './Janela.vue'
import PaginaTransp from './PaginaTransp.vue'
import { useAtualizar } from './atualizar'

// Motoristas ou operadores: listar, ver detalhes, adicionar (acesso por email), reenviar acesso e apagar.
// O operador só vê; quem gerencia é a transportadora.
const props = defineProps<{ perfil: Membro['perfil'] }>()
const nomes = { motorista: ['Motoristas', 'motorista'], operador: ['Operadores', 'operador'] } as const
const titulo = computed(() => nomes[props.perfil][0])
const singular = computed(() => nomes[props.perfil][1])
const sessao = useSessao()
const gere = computed(() => podeGerir(sessao.usuario))

const { dados, erro: erroLista, carregando, atualizar } = useAtualizar(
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

const SITUACAO: Record<SituacaoMotorista, { rotulo: string; classe: string }> = {
  livre: { rotulo: 'Livre', classe: 'origem' },
  escalado: { rotulo: 'Escalado', classe: 'origem' },
  em_viagem: { rotulo: 'Em viagem', classe: 'estrada' },
  no_porto: { rotulo: 'No porto', classe: 'porto' },
}
const resumo = computed(() =>
  props.perfil === 'motorista'
    ? (['livre', 'escalado', 'em_viagem', 'no_porto'] as SituacaoMotorista[]).map((s) => ({ rotulo: SITUACAO[s].rotulo, valor: lista.value.filter((m) => m.situacao === s).length }))
    : [],
)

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
const cadastrando = ref(false)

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
    cadastrando.value = false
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
  <PaginaTransp :titulo="titulo" :sub="gere ? `${lista.length} cadastrados · o acesso de cada um chega por email` : 'Você está como operador: pode ver a equipe, mas só a transportadora cadastra, reenvia acesso ou apaga.'">
    <template v-if="gere" #acoes>
      <button type="button" class="tp-botao" @click="cadastrando = true">+ Cadastrar {{ singular }}</button>
    </template>

    <p v-if="aviso" role="status" class="tp-aviso">{{ aviso }}</p>
    <p v-if="(erro && !cadastrando) || erroLista" role="alert" class="tp-erro">{{ erro || erroLista }}</p>

    <dl v-if="resumo.length" class="tp-grade metricas">
      <div v-for="r in resumo" :key="r.rotulo" class="tp-metrica"><dt>{{ r.rotulo }}</dt><dd>{{ r.valor }}</dd></div>
    </dl>

    <section class="tp-cartao" :aria-label="`${titulo} cadastrados`">
      <div v-if="!carregando && !lista.length" class="tp-vazio">
        <p>Nenhum {{ singular }} cadastrado ainda.</p>
        <button v-if="gere" type="button" class="tp-botao" @click="cadastrando = true">+ Cadastrar o primeiro</button>
      </div>
      <ul v-else class="tp-lista">
        <li v-for="m in lista" :key="m.id">
          <div class="linha">
            <span class="avatar" aria-hidden="true">{{ m.nome.charAt(0).toUpperCase() }}</span>
            <div class="quem">
              <button type="button" class="tp-link nome" :aria-expanded="aberto === m.id" @click="aberto = aberto === m.id ? null : m.id">{{ m.nome }}</button>
              <span class="tp-nota">{{ m.email }}</span>
            </div>
            <div class="selos">
              <span v-if="perfil === 'motorista'" class="tp-selo" :class="SITUACAO[m.situacao].classe">
                {{ SITUACAO[m.situacao].rotulo }}<template v-if="m.caminhao && m.situacao !== 'livre'"> · {{ m.caminhao.placa }}</template>
              </span>
              <span v-if="cnh(m)?.aviso" class="tp-selo alerta">CNH {{ cnh(m)!.aviso }}</span>
            </div>
            <div v-if="gere" class="botoes">
              <button type="button" class="tp-botao-2 peq" :disabled="ocupado" :aria-label="`Reenviar acesso de ${m.nome}`" @click="reenviar(m)">Reenviar acesso</button>
              <button type="button" class="tp-botao-linha peq" :disabled="ocupado" :aria-label="`Apagar ${m.nome}`" @click="apagar(m)">Apagar</button>
            </div>
          </div>
          <dl v-if="aberto === m.id" class="tp-dados detalhes">
            <template v-if="m.perfil === 'motorista'">
              <div><dt>CNH</dt><dd>{{ m.dados.cnh ?? '—' }}</dd></div>
              <div><dt>Validade da CNH</dt><dd>{{ cnh(m)?.data ?? 'Não informada' }}<strong v-if="cnh(m)?.aviso"> ({{ cnh(m)!.aviso }})</strong></dd></div>
              <div><dt>Telefone</dt><dd>{{ m.dados.telefone || '—' }}</dd></div>
              <div><dt>Caminhão hoje</dt><dd>{{ m.caminhao ? `${m.caminhao.placa} · ${STATUS[m.caminhao.status].rotulo}` : 'Nenhum' }}</dd></div>
              <div><dt>Viagens hoje</dt><dd>{{ m.viagens }} ({{ m.concluidas }} concluídas)</dd></div>
              <div><dt>Pontualidade</dt><dd>{{ m.chegaram ? `${m.pontuais} de ${m.chegaram} chegaram dentro da janela` : 'Ainda sem chegadas' }}</dd></div>
            </template>
            <div><dt>Cadastrado em</dt><dd>{{ new Date(m.criadoEm).toLocaleString('pt-BR') }}</dd></div>
          </dl>
        </li>
      </ul>
    </section>

    <Janela v-model="cadastrando" :titulo="`Cadastrar ${singular}`" sub="O login e uma senha gerada chegam por email.">
      <form class="tp-form coluna" @submit.prevent="adicionar">
        <label class="tp-campo">Nome <input v-model="novo.nome" required maxlength="120" autocomplete="off" /></label>
        <label class="tp-campo">Email <input v-model="novo.email" type="email" required autocomplete="off" /></label>
        <template v-if="perfil === 'motorista'">
          <label class="tp-campo">CNH <input v-model="novo.cnh" required maxlength="20" inputmode="numeric" /></label>
          <label class="tp-campo">Validade da CNH <input v-model="novo.cnhValidade" type="date" /></label>
          <label class="tp-campo">Telefone <input v-model="novo.telefone" type="tel" maxlength="30" /></label>
        </template>
        <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
        <div><button class="tp-botao" :disabled="ocupado">{{ ocupado ? 'Enviando…' : 'Cadastrar e enviar acesso' }}</button></div>
      </form>
    </Janela>

    <div v-if="perfil === 'operador'" class="tp-grade g2">
      <section class="tp-cartao" aria-labelledby="t-perm">
        <h2 id="t-perm">O que o operador pode fazer</h2>
        <ul class="tp-lista permissoes">
          <li><strong>Pode</strong> ver o início, as viagens, o mapa, os transportes, os clientes e a equipe</li>
          <li><strong>Pode</strong> atribuir e trocar o motorista de cada viagem</li>
          <li><strong>Não pode</strong> cadastrar, reenviar acesso ou apagar ninguém, nem mudar o perfil ou a frota</li>
        </ul>
      </section>
      <section class="tp-cartao" aria-labelledby="t-ativ">
        <h2 id="t-ativ">Registro de atividades</h2>
        <p v-if="!dados.atividades.length" class="tp-nota">Nada registrado ainda.</p>
        <ol v-else class="tp-lista atividades">
          <li v-for="a in dados.atividades" :key="a.id">
            <span class="tp-nota tp-num">{{ new Date(a.criadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) }}</span>
            <span><strong>{{ a.usuarioNome }}</strong> {{ a.descricao.charAt(0).toLowerCase() + a.descricao.slice(1) }}</span>
          </li>
        </ol>
      </section>
    </div>
  </PaginaTransp>
</template>

<style scoped>
.linha {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}
.avatar {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--color-tinta);
  color: #fff;
  font-weight: 700;
}
.quem {
  display: grid;
  min-width: 0;
  flex: 1 1 180px;
}
.nome {
  justify-self: start;
  font-weight: 700;
}
.quem .tp-nota {
  overflow: hidden;
  text-overflow: ellipsis;
}
.selos {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.botoes {
  display: flex;
  gap: 6px;
  margin-left: auto;
}
.detalhes {
  margin: 12px 0 0 52px;
}
@media (max-width: 480px) {
  .detalhes {
    margin-left: 0;
  }
}
.atividades {
  max-height: 320px;
  overflow-y: auto;
}
.atividades li {
  display: grid;
  gap: 2px;
}
</style>
