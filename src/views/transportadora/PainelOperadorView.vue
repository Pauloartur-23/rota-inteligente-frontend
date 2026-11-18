<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { type AlertaTransp, api, type Membro, type Pedido, type Viagem, type Viagens } from '../../api'
import { hora } from '../../status'
import { useSessao } from '../../stores/sessao'
import Janela from './Janela.vue'
import PaginaTransp from './PaginaTransp.vue'
import SeloStatus from './SeloStatus.vue'
import { useAtualizar } from './atualizar'
import { vencimento } from './vencimento'

// Painel do operador: o trabalho do turno é dividir a carga dos pedidos e pôr um motorista
// em cada caminhão (das viagens de hoje e dos pedidos), sem escalar quem está com documento vencido.
type Carga = {
  id: number
  placa: string
  toneladas: number
  data: string | null
  pedido: { id: number; codigo: string; cliente: string; produto: string; origem: string; prazo: string | null }
  motorista: { id: number; nome: string } | null
}
const sessao = useSessao()
const router = useRouter()
const { dados, erro, atualizar } = useAtualizar(
  async () => {
    const [v, equipe, alertas, pedidos, cargas] = await Promise.all([
      api.get<Viagens>('/transportadora/viagens'),
      api.get<Membro[]>('/transportadora/equipe'),
      api.get<AlertaTransp[]>('/transportadora/alertas'),
      api.get<Pedido[]>('/transportadora/pedidos'),
      api.get<Carga[]>('/transportadora/cargas'),
    ])
    return { ...v, motoristas: equipe.filter((m) => m.perfil === 'motorista'), alertas, pedidos, cargas }
  },
  { agora: '', viagens: [] as Viagem[], motoristas: [] as Membro[], alertas: [] as AlertaTransp[], pedidos: [] as Pedido[], cargas: [] as Carga[] },
)

const ms = (d: string | null) => (d ? +new Date(d) : Infinity)
const agora = computed(() => +new Date(dados.value.agora || Date.now()))

// Documentos do motorista: o pior estado decide o aviso na hora de escalar
function docs(m: Membro) {
  const lista = [
    { nome: 'CNH', v: vencimento(m.dados.cnhValidade) },
    { nome: 'toxicológico', v: vencimento(m.dados.toxicologicoValidade) },
    ...(m.dados.mopp ? [{ nome: 'MOPP', v: vencimento(m.dados.moppValidade) }] : []),
  ]
  const vencido = lista.find((d) => d.v?.estado === 'vencido')
  const vence = lista.find((d) => d.v?.estado === 'vence')
  return vencido ? { grave: true, texto: `${vencido.nome} vencido` } : vence ? { grave: false, texto: `${vence.nome} ${vence.v!.aviso}` } : null
}
const SITUACAO = { livre: 'livre', escalado: 'escalado', em_viagem: 'em viagem', no_porto: 'no porto' } as const
// Livres e com documentos em dia primeiro
const opcoes = computed(() =>
  [...dados.value.motoristas].sort(
    (a, b) => Number(!!docs(a)?.grave) - Number(!!docs(b)?.grave) || Number(b.situacao === 'livre') - Number(a.situacao === 'livre') || a.nome.localeCompare(b.nome),
  ),
)
const rotuloOpcao = (m: Membro) =>
  `${m.nome} · ${m.situacao === 'livre' ? 'livre' : m.caminhao ? `hoje no ${m.caminhao.placa}` : SITUACAO[m.situacao]}${m.dados.cnhCategoria ? ` · CNH ${m.dados.cnhCategoria}` : ''}${docs(m) ? ` · ⚠ ${docs(m)!.texto}` : ''}`

// Filas de trabalho
const viagensSem = computed(() =>
  dados.value.viagens.filter((v) => !v.motoristaId && ['na_fila_empresa', 'liberado'].includes(v.status)).sort((a, b) => ms(a.saidaSugerida) - ms(b.saidaSugerida)),
)
const cargasSem = computed(() => dados.value.cargas.filter((c) => !c.motorista))
const paraDividir = computed(() => dados.value.pedidos.filter((p) => p.falta > 0).sort((a, b) => ms(a.prazo) - ms(b.prazo)))
const docAlerta = computed(() => dados.value.motoristas.filter((m) => docs(m)))
const proximas = computed(() =>
  dados.value.viagens
    .filter((v) => v.status === 'liberado' && v.saidaSugerida && ms(v.saidaSugerida) - agora.value <= 3_600_000)
    .sort((a, b) => ms(a.saidaSugerida) - ms(b.saidaSugerida)),
)
const motoristasOrdenados = computed(() => [...dados.value.motoristas].sort((a, b) => Number(b.situacao === 'livre') - Number(a.situacao === 'livre') || a.nome.localeCompare(b.nome)))

type Aba = 'hoje' | 'pedidos' | 'dividir'
const aba = ref<Aba>('hoje')
const tarefas = computed(() => [
  { aba: 'hoje' as Aba, valor: viagensSem.value.length, rotulo: 'viagens de hoje sem motorista' },
  { aba: 'pedidos' as Aba, valor: cargasSem.value.length, rotulo: 'caminhões de pedidos sem motorista' },
  { aba: 'dividir' as Aba, valor: paraDividir.value.length, rotulo: 'pedidos com carga para dividir' },
])
const totalTarefas = computed(() => tarefas.value.reduce((s, t) => s + t.valor, 0))
const irPara = (a: Aba) => {
  aba.value = a
  document.getElementById('filas')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// Atribuições
const escolha = reactive<Record<string, number | null>>({})
const salvando = ref<string | null>(null)
const msg = ref('')
const falha = ref('')
async function salvar(chave: string, fn: () => Promise<unknown>, ok: string) {
  salvando.value = chave
  msg.value = falha.value = ''
  try {
    await fn()
    msg.value = ok
    delete escolha[chave]
    await atualizar()
  } catch (e) {
    falha.value = (e as Error).message
  } finally {
    salvando.value = null
  }
}
const nomeDe = (id: number | null | undefined) => dados.value.motoristas.find((m) => m.id === id)?.nome
const confirmaDoc = (id: number | null | undefined) => {
  const m = dados.value.motoristas.find((x) => x.id === id)
  const d = m && docs(m)
  return !d?.grave || confirm(`${m!.nome} está com ${d.texto}. O terminal pode barrar a entrada. Escalar mesmo assim?`)
}
const atribuirViagem = (v: Viagem) =>
  confirmaDoc(escolha[`v${v.id}`]) &&
  salvar(`v${v.id}`, () => api.post(`/transportadora/viagens/${v.id}/motorista`, { motoristaId: escolha[`v${v.id}`] }), `${nomeDe(escolha[`v${v.id}`])} vai no caminhão ${v.placa}.`)
const atribuirCarga = (c: Carga) =>
  confirmaDoc(escolha[`c${c.id}`]) &&
  salvar(
    `c${c.id}`,
    () => api.patch(`/transportadora/pedidos/${c.pedido.id}/cargas/${c.id}`, { motoristaId: escolha[`c${c.id}`] }),
    `${nomeDe(escolha[`c${c.id}`])} vai no caminhão ${c.placa} do pedido ${c.pedido.codigo}.`,
  )

// Abrir pedido pelo código
const abrindo = ref(false)
const codigo = ref('')
const falhaAbrir = ref('')
async function abrirPedido() {
  falhaAbrir.value = ''
  try {
    const { id } = await api.post<{ id: number }>('/transportadora/pedidos/abrir', { codigo: codigo.value })
    router.push(`/transportadora/pedidos/${id}`)
  } catch (e) {
    falhaAbrir.value = (e as Error).message
  }
}
const prazo = (p: Pedido) => {
  if (!p.prazo) return { texto: 'sem prazo', urgente: false }
  const dias = Math.ceil((ms(p.prazo) - Date.now()) / 86_400_000)
  return { texto: dias < 0 ? `atrasado ${-dias} dia(s)` : dias === 0 ? 'prazo hoje' : `prazo em ${dias} dia(s)`, urgente: dias <= 1 }
}
const pct = (p: Pedido) => Math.min(100, Math.round((p.dividido / p.toneladas) * 100))
const primeiroNome = computed(() => (sessao.usuario?.nome ?? '').split(' ')[0])
</script>

<template>
  <PaginaTransp :titulo="`Bom turno, ${primeiroNome}`">
    <template #sub>{{ sessao.usuario?.organizacao?.nome }}<span v-if="dados.agora"> · relógio da operação {{ hora(dados.agora) }}</span> · atualiza a cada 30 segundos</template>
    <template #acoes>
      <button type="button" class="tp-botao" @click="abrindo = true">Abrir pedido</button>
      <RouterLink to="/transportadora/agenda" class="tp-botao">Agenda</RouterLink>
    </template>

    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
    <p v-if="msg" role="status" class="tp-aviso">{{ msg }}</p>
    <p v-if="falha" role="alert" class="tp-erro">{{ falha }}</p>

    <!-- Tarefas do turno -->
    <section class="turno" aria-labelledby="t-turno">
      <div class="turno-topo">
        <h2 id="t-turno">{{ totalTarefas ? `${totalTarefas} tarefas no turno` : 'Tudo em dia' }}</h2>
        <p>{{ totalTarefas ? 'Toque numa tarefa para ir direto a ela.' : 'Nenhum caminhão sem motorista e nenhum pedido para dividir.' }}</p>
      </div>
      <div class="tarefas">
        <button v-for="t in tarefas" :key="t.aba" type="button" class="tarefa" :class="{ zerada: !t.valor }" @click="irPara(t.aba)">
          <strong class="tp-num">{{ t.valor }}</strong>
          <span>{{ t.rotulo }}</span>
        </button>
        <RouterLink to="/transportadora/motoristas" class="tarefa" :class="{ zerada: !docAlerta.length }">
          <strong class="tp-num">{{ docAlerta.length }}</strong>
          <span>motoristas com documento vencendo ou vencido</span>
        </RouterLink>
      </div>
    </section>

    <div class="colunas">
      <!-- Filas de trabalho -->
      <section id="filas" class="tp-secao filas" aria-label="Filas de trabalho">
        <div class="tp-chips" role="tablist" aria-label="Escolher fila">
          <button type="button" role="tab" class="tp-chip" :aria-pressed="aba === 'hoje'" :aria-selected="aba === 'hoje'" @click="aba = 'hoje'">
            Viagens de hoje <span class="n">{{ viagensSem.length }}</span>
          </button>
          <button type="button" role="tab" class="tp-chip" :aria-pressed="aba === 'pedidos'" :aria-selected="aba === 'pedidos'" @click="aba = 'pedidos'">
            Caminhões dos pedidos <span class="n">{{ cargasSem.length }}</span>
          </button>
          <button type="button" role="tab" class="tp-chip" :aria-pressed="aba === 'dividir'" :aria-selected="aba === 'dividir'" @click="aba = 'dividir'">
            Pedidos para dividir <span class="n">{{ paraDividir.length }}</span>
          </button>
        </div>

        <!-- Viagens de hoje sem motorista -->
        <template v-if="aba === 'hoje'">
          <p class="tp-nota">Caminhões que ainda vão sair hoje, da saída mais próxima para a mais distante.</p>
          <div v-if="!viagensSem.length" class="tp-vazio"><p>Todas as viagens de hoje que vão sair já têm motorista.</p></div>
          <ul v-else class="tp-cartao tp-lista">
            <li v-for="v in viagensSem" :key="v.id" class="item">
              <div class="hora-grande tp-num">{{ v.saidaSugerida ? hora(v.saidaSugerida) : '—' }}</div>
              <div class="info">
                <div class="linha1"><span class="tp-mono">{{ v.placa }}</span><SeloStatus :status="v.status" /></div>
                <span class="tp-nota">{{ v.origem }} → porto · {{ v.cliente }} · {{ v.toneladas }} t<span v-if="v.janelaInicio"> · janela {{ hora(v.janelaInicio) }}</span></span>
              </div>
              <form class="atribuir" @submit.prevent="atribuirViagem(v)">
                <label class="tp-campo">
                  <span class="sr-only">Motorista para {{ v.placa }}</span>
                  <select v-model="escolha[`v${v.id}`]">
                    <option :value="undefined" disabled>Escolha o motorista</option>
                    <option v-for="m in opcoes" :key="m.id" :value="m.id">{{ rotuloOpcao(m) }}</option>
                  </select>
                </label>
                <button class="tp-botao peq" :disabled="!escolha[`v${v.id}`] || salvando === `v${v.id}`">{{ salvando === `v${v.id}` ? 'Salvando…' : 'Atribuir' }}</button>
              </form>
            </li>
          </ul>
        </template>

        <!-- Caminhões de pedidos sem motorista -->
        <template v-else-if="aba === 'pedidos'">
          <p class="tp-nota">Caminhões que você já incluiu nos pedidos, mas ainda sem motorista.</p>
          <div v-if="!cargasSem.length" class="tp-vazio"><p>Todos os caminhões dos pedidos têm motorista.</p></div>
          <ul v-else class="tp-cartao tp-lista">
            <li v-for="c in cargasSem" :key="c.id" class="item">
              <div class="hora-grande tp-num">{{ c.data ? new Date(c.data).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '—' }}</div>
              <div class="info">
                <div class="linha1">
                  <span class="tp-mono">{{ c.placa }}</span>
                  <RouterLink :to="`/transportadora/pedidos/${c.pedido.id}`" class="tp-link tp-mono">{{ c.pedido.codigo }}</RouterLink>
                </div>
                <span class="tp-nota">{{ c.pedido.origem }} · {{ c.pedido.cliente }} · {{ c.toneladas }} t de {{ c.pedido.produto.toLowerCase() }}</span>
              </div>
              <form class="atribuir" @submit.prevent="atribuirCarga(c)">
                <label class="tp-campo">
                  <span class="sr-only">Motorista para {{ c.placa }}</span>
                  <select v-model="escolha[`c${c.id}`]">
                    <option :value="undefined" disabled>Escolha o motorista</option>
                    <option v-for="m in opcoes" :key="m.id" :value="m.id">{{ rotuloOpcao(m) }}</option>
                  </select>
                </label>
                <button class="tp-botao peq" :disabled="!escolha[`c${c.id}`] || salvando === `c${c.id}`">{{ salvando === `c${c.id}` ? 'Salvando…' : 'Atribuir' }}</button>
              </form>
            </li>
          </ul>
        </template>

        <!-- Pedidos com carga para dividir -->
        <template v-else>
          <p class="tp-nota">Pedidos abertos que ainda têm toneladas sem caminhão, do prazo mais curto para o mais longo.</p>
          <div v-if="!paraDividir.length" class="tp-vazio">
            <p>Nenhum pedido com carga para dividir.</p>
            <button type="button" class="tp-botao" @click="abrindo = true">Abrir pedido pelo código</button>
          </div>
          <ul v-else class="pedidos">
            <li v-for="p in paraDividir" :key="p.id">
              <RouterLink :to="`/transportadora/pedidos/${p.id}`" class="pedido">
                <div class="linha1">
                  <span class="tp-mono forte">{{ p.codigo }}</span>
                  <span class="tp-selo" :class="prazo(p).urgente ? 'alerta' : 'neutro'">{{ prazo(p).texto }}</span>
                </div>
                <strong>{{ p.cliente }} · {{ p.produto }}</strong>
                <div class="progresso">
                  <span class="tp-trilho" aria-hidden="true"><div :style="{ width: `${pct(p)}%` }" /></span>
                  <span class="tp-num">{{ pct(p) }}%</span>
                </div>
                <span class="tp-nota">Faltam {{ p.falta.toLocaleString('pt-BR') }} t · cerca de {{ Math.ceil(p.falta / 37) }} caminhões</span>
                <span class="ver">Dividir carga →</span>
              </RouterLink>
            </li>
          </ul>
        </template>
      </section>

      <!-- Lateral: motoristas, próximas saídas e alertas -->
      <aside class="lateral">
        <section class="tp-cartao" aria-labelledby="t-mot">
          <h2 id="t-mot">Motoristas <small>{{ motoristasOrdenados.filter((m) => m.situacao === 'livre').length }} livres</small></h2>
          <p v-if="!motoristasOrdenados.length" class="tp-nota">Nenhum motorista cadastrado.</p>
          <ul v-else class="tp-lista">
            <li v-for="m in motoristasOrdenados.slice(0, 8)" :key="m.id" class="motorista">
              <span class="avatar" aria-hidden="true">{{ m.nome.split(' ').slice(0, 2).map((x) => x[0]).join('').toUpperCase() }}</span>
              <span class="quem">
                <strong>{{ m.nome }}</strong>
                <span class="tp-nota">{{ m.situacao === 'livre' ? 'Livre' : m.caminhao ? `${SITUACAO[m.situacao]} · ${m.caminhao.placa}` : SITUACAO[m.situacao] }}</span>
              </span>
              <span v-if="docs(m)" class="tp-selo" :class="docs(m)!.grave ? 'alerta' : 'neutro'">{{ docs(m)!.texto }}</span>
            </li>
          </ul>
          <RouterLink to="/transportadora/motoristas" class="tp-link">Ver todos</RouterLink>
        </section>

        <section class="tp-cartao" aria-labelledby="t-prox">
          <h2 id="t-prox">Saem na próxima hora</h2>
          <p v-if="!proximas.length" class="tp-nota">Nenhuma saída na próxima hora.</p>
          <ul v-else class="tp-lista">
            <li v-for="v in proximas.slice(0, 6)" :key="v.id" class="saida">
              <strong class="tp-num">{{ hora(v.saidaSugerida) }}</strong>
              <span class="tp-mono">{{ v.placa }}</span>
              <span :class="{ 'tp-fraco': !v.motoristaId }">{{ v.motoristaId ? v.motorista : 'Sem motorista' }}</span>
            </li>
          </ul>
        </section>

        <section class="tp-cartao" aria-labelledby="t-alertas">
          <h2 id="t-alertas">Alertas recentes</h2>
          <p v-if="!dados.alertas.length" class="tp-nota">Nenhum alerta hoje.</p>
          <ul v-else class="tp-lista">
            <li v-for="a in dados.alertas.slice(0, 5)" :key="a.id"><strong class="tp-num">{{ hora(a.hora) }}</strong> {{ a.descricao }}</li>
          </ul>
          <RouterLink to="/transportadora/avisos" class="tp-link">Ver avisos e mandar mensagem</RouterLink>
        </section>
      </aside>
    </div>

    <Janela v-model="abrindo" titulo="Abrir pedido" sub="Digite o código que o cliente passou. O pedido passa a ser desta transportadora.">
      <form class="tp-form coluna" @submit.prevent="abrirPedido">
        <label class="tp-campo">Código do pedido <input v-model="codigo" required maxlength="30" autocapitalize="characters" placeholder="Ex.: PED-SOJA-01" class="tp-mono" /></label>
        <p v-if="falhaAbrir" role="alert" class="tp-erro">{{ falhaAbrir }}</p>
        <div><button class="tp-botao">Abrir e dividir a carga</button></div>
      </form>
    </Janela>
  </PaginaTransp>
</template>

<style scoped>
/* Faixa preta das tarefas do turno */
.turno {
  display: grid;
  gap: 16px;
  padding: 24px;
  border-radius: 20px;
  background: linear-gradient(180deg, #1f1f1f 0%, #000 100%);
  color: #fff;
}
.turno-topo h2 {
  margin: 0;
  font-size: 26px;
}
.turno-topo p {
  margin: 4px 0 0;
  color: #bdbdbd;
}
.tarefas {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
@media (min-width: 900px) {
  .tarefas {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.tarefa {
  display: grid;
  gap: 4px;
  padding: 14px 16px;
  border: 1px solid rgb(255 255 255 / 0.14);
  border-radius: 14px;
  background: rgb(255 255 255 / 0.06);
  color: #fff;
  font: inherit;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 0.15s, transform 0.15s;
}
.tarefa:hover,
.tarefa:focus-visible {
  background: rgb(255 255 255 / 0.14);
  transform: translateY(-1px);
}
.tarefa strong {
  font-size: 30px;
  line-height: 1;
}
.tarefa span {
  color: #d6d6d6;
  font-size: 13px;
}
.tarefa.zerada {
  opacity: 0.55;
}

.colunas {
  display: grid;
  gap: 16px;
  align-items: start;
}
@media (min-width: 1024px) {
  .colunas {
    grid-template-columns: minmax(0, 1fr) 340px;
  }
}
.filas {
  scroll-margin-top: 16px;
}
.lateral {
  display: grid;
  gap: 12px;
}

.item {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  align-items: center;
  gap: 8px 14px;
}
.hora-grande {
  font-size: 20px;
  font-weight: 700;
}
.info {
  display: grid;
  gap: 4px;
  min-width: 0;
}
.linha1 {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.atribuir {
  display: flex;
  grid-column: 1 / -1;
  align-items: center;
  gap: 8px;
}
@media (min-width: 720px) {
  .item {
    grid-template-columns: 64px minmax(0, 1fr) minmax(260px, 340px);
  }
  .atribuir {
    grid-column: auto;
  }
}
.atribuir .tp-campo {
  flex: 1;
  min-width: 0;
}

.pedidos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.pedido {
  display: grid;
  gap: 8px;
  height: 100%;
  padding: 18px;
  border: 1px solid var(--color-borda);
  border-radius: 16px;
  color: inherit;
  text-decoration: none;
  transition: box-shadow 0.2s ease, transform 0.2s ease, border-color 0.2s ease;
}
.pedido:hover,
.pedido:focus-visible {
  border-color: var(--color-tinta);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.08);
  transform: translateY(-2px);
}
.pedido .linha1 {
  justify-content: space-between;
}
.forte {
  font-weight: 700;
}
.progresso {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 10px;
}
.ver {
  justify-self: end;
  font-weight: 500;
}

.motorista {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 4px 10px;
}
.motorista .tp-selo {
  grid-column: 2;
  justify-self: start;
}
.avatar {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: linear-gradient(180deg, #2b2b2b 0%, #0d0d0d 100%);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
}
.quem {
  display: grid;
  min-width: 0;
}
.quem strong,
.quem .tp-nota {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.saida {
  display: grid;
  grid-template-columns: auto auto 1fr;
  align-items: center;
  gap: 10px;
}
.saida > span:last-child {
  overflow: hidden;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tp-link {
  justify-self: start;
}
</style>
