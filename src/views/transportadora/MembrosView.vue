<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { type Atividade, api, type Membro, type PedidoEquipe, type SituacaoMotorista } from '../../api'
import { STATUS } from '../../status'
import { podeGerir, useSessao } from '../../stores/sessao'
import Janela from './Janela.vue'
import PaginaTransp from './PaginaTransp.vue'
import { useAtualizar } from './atualizar'
import { baixarModelo, COLUNAS, lerPlanilha } from './planilha'
import { cpfFormatado, vencimento } from './vencimento'

// Motoristas ou operadores: lista com busca, cadastro um a um ou por planilha, convite para
// autocadastro (com aprovação), reenviar acesso e apagar. O operador só vê.
const props = defineProps<{ perfil: Membro['perfil'] }>()
const nomes = { motorista: ['Motoristas', 'motorista'], operador: ['Operadores', 'operador'] } as const
const titulo = computed(() => nomes[props.perfil][0])
const singular = computed(() => nomes[props.perfil][1])
const sessao = useSessao()
const gere = computed(() => podeGerir(sessao.usuario))

const { dados, erro: erroLista, carregando, atualizar } = useAtualizar(
  async () => {
    const [equipe, atividades, pedidos] = await Promise.all([
      api.get<Membro[]>('/transportadora/equipe'),
      props.perfil === 'operador' ? api.get<Atividade[]>('/transportadora/atividades') : Promise.resolve([] as Atividade[]),
      podeGerir(sessao.usuario) ? api.get<PedidoEquipe[]>('/transportadora/pedidos-equipe') : Promise.resolve([] as PedidoEquipe[]),
    ])
    return { equipe, atividades, pedidos }
  },
  { equipe: [] as Membro[], atividades: [] as Atividade[], pedidos: [] as PedidoEquipe[] },
)
const busca = ref('')
const lista = computed(() => {
  const q = busca.value.trim().toLowerCase()
  return dados.value.equipe.filter((m) => m.perfil === props.perfil && (!q || [m.nome, m.email, m.dados.cpf, m.dados.cnh].some((s) => s?.toLowerCase().includes(q))))
})
const total = computed(() => dados.value.equipe.filter((m) => m.perfil === props.perfil).length)
const pedidos = computed(() => dados.value.pedidos.filter((p) => p.perfil === props.perfil))

const SITUACAO: Record<SituacaoMotorista, { rotulo: string; classe: string }> = {
  livre: { rotulo: 'Livre', classe: 'origem' },
  escalado: { rotulo: 'Escalado', classe: 'origem' },
  em_viagem: { rotulo: 'Em viagem', classe: 'estrada' },
  no_porto: { rotulo: 'No porto', classe: 'porto' },
}
// Documentos com validade (motorista): o pior estado vira selo na lista
const docs = (m: Membro) =>
  [
    { nome: 'CNH', v: vencimento(m.dados.cnhValidade) },
    { nome: 'Toxicológico', v: vencimento(m.dados.toxicologicoValidade) },
    ...(m.dados.mopp ? [{ nome: 'MOPP', v: vencimento(m.dados.moppValidade) }] : []),
  ].filter((d) => d.v)
const alertaDoc = (m: Membro) => docs(m).find((d) => d.v!.estado !== 'ok')
const resumo = computed(() => {
  const ms = dados.value.equipe.filter((m) => m.perfil === props.perfil)
  return props.perfil === 'motorista'
    ? [
        { rotulo: 'Motoristas', valor: ms.length, destaque: true },
        { rotulo: 'Livres', valor: ms.filter((m) => m.situacao === 'livre').length },
        { rotulo: 'Em viagem ou no porto', valor: ms.filter((m) => m.situacao === 'em_viagem' || m.situacao === 'no_porto').length },
        { rotulo: 'Documento vencendo', valor: ms.filter(alertaDoc).length },
      ]
    : [
        { rotulo: 'Operadores', valor: ms.length, destaque: true },
        { rotulo: 'Planejadores de carga', valor: ms.filter((m) => m.dados.funcao === 'Planejador de carga').length },
        { rotulo: 'Despachantes', valor: ms.filter((m) => m.dados.funcao === 'Despachante').length },
        { rotulo: 'Supervisores', valor: ms.filter((m) => m.dados.funcao === 'Supervisor').length },
      ]
})

const aviso = ref('')
const erro = ref('')
const ocupado = ref(false)
async function acao(fn: () => Promise<unknown>, ok: string) {
  erro.value = aviso.value = ''
  ocupado.value = true
  try {
    await fn()
    aviso.value = ok
    await atualizar()
    return true
  } catch (e) {
    erro.value = (e as Error).message
    return false
  } finally {
    ocupado.value = false
  }
}

// Cadastro um a um
const VAZIO = { nome: '', email: '', cpf: '', nascimento: '', telefone: '', cidade: '', cnh: '', cnhCategoria: 'E', cnhValidade: '', ear: true, toxicologicoValidade: '', mopp: false, moppValidade: '', funcao: 'Planejador de carga', turno: 'Integral' }
const novo = reactive({ ...VAZIO })
const cadastrando = ref(false)
const adicionar = async () => {
  const { funcao, turno, ...mot } = novo
  const corpo = props.perfil === 'motorista' ? { perfil: 'motorista', ...mot } : { perfil: 'operador', nome: novo.nome, email: novo.email, cpf: novo.cpf, telefone: novo.telefone, funcao, turno }
  const ok = await acao(() => api.post('/transportadora/equipe', corpo), `${novo.nome} cadastrado. Login e senha enviados para ${novo.email}.`)
  if (ok) Object.assign(novo, VAZIO), (cadastrando.value = false)
}

// Importação por planilha
const importando = ref(false)
const linhas = ref<Record<string, string>[]>([])
const arquivo = ref('')
const resultado = ref<{ criados: number; erros: { linha: number; erro: string }[] } | null>(null)
async function escolher(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  erro.value = ''
  resultado.value = null
  linhas.value = []
  if (!f) return
  arquivo.value = f.name
  try {
    linhas.value = await lerPlanilha(f, props.perfil)
  } catch (err) {
    erro.value = (err as Error).message
  }
}
const importar = () =>
  acao(async () => {
    resultado.value = await api.post('/transportadora/equipe/importar', { perfil: props.perfil, linhas: linhas.value })
    if (!resultado.value!.erros.length) linhas.value = []
  }, 'Importação terminada.')
watch(importando, (v) => !v && ((linhas.value = []), (resultado.value = null), (arquivo.value = '')))

// Convite e pedidos de entrada
const convidando = ref(false)
const codigo = ref('')
const linkConvite = computed(() => `${location.origin}/cadastro?convite=${codigo.value}&perfil=${props.perfil}`)
const copiado = ref(false)
async function abrirConvite() {
  convidando.value = true
  codigo.value = (await api.get<{ codigo: string }>('/transportadora/convite')).codigo
}
async function novoConvite() {
  if (!confirm('Gerar um código novo? O código atual deixa de funcionar.')) return
  codigo.value = (await api.post<{ codigo: string }>('/transportadora/convite/novo')).codigo
}
async function copiar() {
  await navigator.clipboard.writeText(linkConvite.value).catch(() => {})
  copiado.value = true
  setTimeout(() => (copiado.value = false), 2000)
}
const aprovar = (p: PedidoEquipe) => acao(() => api.post(`/transportadora/pedidos-equipe/${p.id}/aprovar`), `${p.nome} aprovado. Login e senha enviados para ${p.email}.`)
const recusar = (p: PedidoEquipe) => confirm(`Recusar o pedido de ${p.nome}?`) && acao(() => api.post(`/transportadora/pedidos-equipe/${p.id}/recusar`), `Pedido de ${p.nome} recusado.`)

// Detalhes, reenviar e apagar
const aberto = ref<Membro | null>(null)
const detalhe = computed({ get: () => !!aberto.value, set: (v) => !v && (aberto.value = null) })
const reenviar = (m: Membro) =>
  confirm(`Gerar uma senha nova para ${m.nome} e mandar para ${m.email}? A senha atual deixa de funcionar.`) &&
  acao(() => api.post(`/transportadora/equipe/${m.id}/reenviar`), `Acesso novo enviado para ${m.email}.`)
const apagar = async (m: Membro) => {
  if (!confirm(`Apagar ${m.nome}? O acesso deixa de funcionar e isso não pode ser desfeito.`)) return
  if (await acao(() => api.del(`/transportadora/equipe/${m.id}`), `${m.nome} foi apagado.`)) aberto.value = null
}
const iniciais = (n: string) => n.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('')
</script>

<template>
  <PaginaTransp
    :titulo="titulo"
    :sub="gere ? `${total} cadastrados · o acesso de cada um chega por email` : 'Você está como operador: pode ver a equipe, mas só a transportadora cadastra, importa, aprova ou apaga.'"
  >
    <template v-if="gere" #acoes>
      <button type="button" class="tp-botao" @click="abrirConvite">Convidar</button>
      <button type="button" class="tp-botao" @click="importando = true">Importar planilha</button>
      <button type="button" class="tp-botao" @click="cadastrando = true">+ Cadastrar {{ singular }}</button>
    </template>

    <p v-if="aviso" role="status" class="tp-aviso">{{ aviso }}</p>
    <p v-if="(erro && !cadastrando && !importando) || erroLista" role="alert" class="tp-erro">{{ erro || erroLista }}</p>

    <dl class="tp-grade metricas">
      <div v-for="r in resumo" :key="r.rotulo" class="tp-metrica" :class="{ destaque: r.destaque }"><dt>{{ r.rotulo }}</dt><dd>{{ r.valor }}</dd></div>
    </dl>

    <section v-if="gere && pedidos.length" class="tp-cartao pedidos" aria-labelledby="t-ped">
      <h2 id="t-ped">Pedidos de entrada <small>{{ pedidos.length }} esperando aprovação</small></h2>
      <ul class="tp-lista">
        <li v-for="p in pedidos" :key="p.id" class="linha">
          <span class="avatar claro" aria-hidden="true">{{ iniciais(p.nome) }}</span>
          <div class="quem">
            <strong>{{ p.nome }}</strong>
            <span class="tp-nota">
              {{ p.email }} · CPF {{ cpfFormatado(p.dados.cpf) }}
              <template v-if="p.perfil === 'motorista'"> · CNH {{ p.dados.cnhCategoria }}</template>
              <template v-else> · {{ p.dados.funcao }}</template>
            </span>
          </div>
          <div class="botoes">
            <button type="button" class="tp-botao peq" :disabled="ocupado" @click="aprovar(p)">Aprovar</button>
            <button type="button" class="tp-botao peq" :disabled="ocupado" @click="recusar(p)">Recusar</button>
          </div>
        </li>
      </ul>
    </section>

    <section class="tp-secao" :aria-label="`${titulo} cadastrados`">
      <form class="tp-form" role="search" @submit.prevent>
        <label class="tp-campo">Buscar <input v-model="busca" type="search" :placeholder="perfil === 'motorista' ? 'Nome, email, CPF ou CNH…' : 'Nome, email ou CPF…'" /></label>
      </form>
      <div v-if="!carregando && !lista.length" class="tp-vazio">
        <p>{{ busca ? 'Ninguém encontrado com essa busca.' : `Nenhum ${singular} cadastrado ainda.` }}</p>
        <div v-if="gere && !busca" class="tp-acoes centro">
          <button type="button" class="tp-botao" @click="cadastrando = true">+ Cadastrar</button>
          <button type="button" class="tp-botao" @click="importando = true">Importar planilha</button>
        </div>
      </div>
      <ul v-else class="cartoes">
        <li v-for="m in lista" :key="m.id">
          <button type="button" class="cartao-membro" :aria-label="`Ver detalhes de ${m.nome}`" @click="aberto = m">
            <span class="avatar" aria-hidden="true">{{ iniciais(m.nome) }}</span>
            <span class="quem">
              <strong>{{ m.nome }}</strong>
              <span class="tp-nota">{{ m.email }}</span>
            </span>
            <span class="selos">
              <template v-if="perfil === 'motorista'">
                <span class="tp-selo" :class="SITUACAO[m.situacao].classe">
                  {{ SITUACAO[m.situacao].rotulo }}<template v-if="m.caminhao && m.situacao !== 'livre'"> · {{ m.caminhao.placa }}</template>
                </span>
                <span v-if="m.dados.cnhCategoria" class="tp-selo neutro">CNH {{ m.dados.cnhCategoria }}</span>
                <span v-if="alertaDoc(m)" class="tp-selo alerta">{{ alertaDoc(m)!.nome }} {{ alertaDoc(m)!.v!.aviso }}</span>
              </template>
              <template v-else>
                <span v-if="m.dados.funcao" class="tp-selo neutro">{{ m.dados.funcao }}</span>
                <span v-if="m.dados.turno" class="tp-selo neutro">{{ m.dados.turno }}</span>
              </template>
            </span>
          </button>
        </li>
      </ul>
    </section>

    <div v-if="perfil === 'operador'" class="tp-grade g2">
      <section class="tp-cartao" aria-labelledby="t-perm">
        <h2 id="t-perm">O que o operador faz</h2>
        <ul class="tp-lista">
          <li><strong>Abre os pedidos</strong> dos clientes pelo código e divide a carga em caminhões e motoristas</li>
          <li><strong>Atribui e troca</strong> o motorista de cada viagem e manda avisos</li>
          <li><strong>Não pode</strong> cadastrar, importar, aprovar ou apagar ninguém, nem mudar o perfil ou a frota</li>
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

    <!-- Detalhes -->
    <Janela v-model="detalhe" :titulo="aberto?.nome ?? ''" :sub="aberto?.email">
      <template v-if="aberto">
        <dl class="tp-dados">
          <div><dt>CPF</dt><dd class="tp-num">{{ cpfFormatado(aberto.dados.cpf) }}</dd></div>
          <div><dt>Telefone</dt><dd>{{ aberto.dados.telefone || '—' }}</dd></div>
          <template v-if="aberto.perfil === 'motorista'">
            <div><dt>Nascimento</dt><dd class="tp-num">{{ vencimento(aberto.dados.nascimento)?.data ?? '—' }}</dd></div>
            <div><dt>Cidade</dt><dd>{{ aberto.dados.cidade || '—' }}</dd></div>
            <div><dt>CNH</dt><dd class="tp-num">{{ aberto.dados.cnh ?? '—' }} · categoria {{ aberto.dados.cnhCategoria ?? '—' }}<template v-if="aberto.dados.ear"> · EAR</template></dd></div>
            <div v-for="d in docs(aberto)" :key="d.nome">
              <dt>{{ d.nome }}</dt>
              <dd class="tp-num">válido até {{ d.v!.data }} <strong v-if="d.v!.aviso">({{ d.v!.aviso }})</strong></dd>
            </div>
            <div><dt>Caminhão hoje</dt><dd>{{ aberto.caminhao ? `${aberto.caminhao.placa} · ${STATUS[aberto.caminhao.status].rotulo}` : 'Nenhum' }}</dd></div>
            <div><dt>Viagens hoje</dt><dd>{{ aberto.viagens }} ({{ aberto.concluidas }} concluídas)</dd></div>
            <div><dt>Pontualidade</dt><dd>{{ aberto.chegaram ? `${aberto.pontuais} de ${aberto.chegaram} dentro da janela` : 'Ainda sem chegadas' }}</dd></div>
          </template>
          <template v-else>
            <div><dt>Função</dt><dd>{{ aberto.dados.funcao ?? '—' }}</dd></div>
            <div><dt>Turno</dt><dd>{{ aberto.dados.turno ?? '—' }}</dd></div>
          </template>
          <div><dt>Na equipe desde</dt><dd class="tp-num">{{ new Date(aberto.criadoEm).toLocaleDateString('pt-BR') }}</dd></div>
        </dl>
        <div v-if="gere" class="tp-acoes">
          <button type="button" class="tp-botao" :disabled="ocupado" @click="reenviar(aberto)">Reenviar acesso</button>
          <button type="button" class="tp-botao" :disabled="ocupado" @click="apagar(aberto)">Apagar</button>
        </div>
      </template>
    </Janela>

    <!-- Cadastro um a um -->
    <Janela v-model="cadastrando" :titulo="`Cadastrar ${singular}`" sub="O login e uma senha gerada chegam por email.">
      <form class="tp-form duas" @submit.prevent="adicionar">
        <label class="tp-campo largo">Nome completo <input v-model="novo.nome" required maxlength="120" autocomplete="off" /></label>
        <label class="tp-campo">Email <input v-model="novo.email" type="email" required autocomplete="off" /></label>
        <label class="tp-campo">CPF <input v-model="novo.cpf" required inputmode="numeric" placeholder="000.000.000-00" maxlength="14" /></label>
        <label class="tp-campo">Telefone <input v-model="novo.telefone" type="tel" maxlength="30" placeholder="(47) 99999-0000" /></label>
        <template v-if="perfil === 'motorista'">
          <label class="tp-campo">Nascimento <input v-model="novo.nascimento" type="date" /></label>
          <label class="tp-campo">Cidade <input v-model="novo.cidade" maxlength="120" /></label>
          <label class="tp-campo">Número da CNH <input v-model="novo.cnh" required maxlength="20" inputmode="numeric" /></label>
          <label class="tp-campo">
            Categoria
            <select v-model="novo.cnhCategoria"><option>C</option><option>D</option><option>E</option></select>
          </label>
          <label class="tp-campo">Validade da CNH <input v-model="novo.cnhValidade" type="date" /></label>
          <label class="tp-campo">Exame toxicológico válido até <input v-model="novo.toxicologicoValidade" type="date" /></label>
          <label class="tp-checar"><input v-model="novo.ear" type="checkbox" /> CNH com EAR (exerce atividade remunerada)</label>
          <label class="tp-checar"><input v-model="novo.mopp" type="checkbox" /> Tem MOPP (cargas perigosas)</label>
          <label v-if="novo.mopp" class="tp-campo">Validade do MOPP <input v-model="novo.moppValidade" type="date" /></label>
        </template>
        <template v-else>
          <label class="tp-campo">
            Função
            <select v-model="novo.funcao"><option>Planejador de carga</option><option>Despachante</option><option>Supervisor</option></select>
          </label>
          <label class="tp-campo">
            Turno
            <select v-model="novo.turno"><option>Manhã</option><option>Tarde</option><option>Noite</option><option>Integral</option></select>
          </label>
        </template>
        <p v-if="erro" role="alert" class="tp-erro largo">{{ erro }}</p>
        <div class="largo"><button class="tp-botao" :disabled="ocupado">{{ ocupado ? 'Enviando…' : 'Cadastrar e enviar acesso' }}</button></div>
      </form>
    </Janela>

    <!-- Importação -->
    <Janela v-model="importando" :titulo="`Importar ${titulo.toLowerCase()}`" sub="Planilha em Excel (.xlsx) ou CSV, uma pessoa por linha. Cada um recebe o acesso por email.">
      <ol class="passos">
        <li>
          <p><strong>Baixe o modelo</strong> e preencha. Colunas: {{ COLUNAS[perfil].map((c) => c.titulo).join(', ') }}.</p>
          <button type="button" class="tp-link" @click="baixarModelo(perfil)">Baixar modelo</button>
        </li>
        <li>
          <p><strong>Escolha o arquivo</strong></p>
          <label class="arquivo">
            <input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" @change="escolher" />
            <span class="tp-botao peq">Escolher arquivo</span>
            <span class="tp-nota">{{ arquivo || 'nenhum arquivo escolhido' }}</span>
          </label>
        </li>
      </ol>
      <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
      <template v-if="linhas.length">
        <p><strong>{{ linhas.length }}</strong> {{ linhas.length === 1 ? 'pessoa encontrada' : 'pessoas encontradas' }}. Confira:</p>
        <div class="tp-tabela previa">
          <table>
            <thead><tr><th>Linha</th><th>Nome</th><th>Email</th><th>CPF</th><th v-if="perfil === 'motorista'">CNH</th></tr></thead>
            <tbody>
              <tr v-for="(l, i) in linhas.slice(0, 50)" :key="i">
                <td class="tp-num">{{ i + 2 }}</td><td>{{ l.nome }}</td><td>{{ l.email }}</td><td class="tp-num">{{ l.cpf }}</td>
                <td v-if="perfil === 'motorista'">{{ l.cnh }} {{ l.cnhCategoria }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div><button type="button" class="tp-botao" :disabled="ocupado" @click="importar">{{ ocupado ? 'Importando…' : `Importar e enviar ${linhas.length} acessos` }}</button></div>
      </template>
      <div v-if="resultado" class="tp-aviso">
        <p><strong>{{ resultado.criados }}</strong> cadastrados.</p>
        <ul v-if="resultado.erros.length" class="erros">
          <li v-for="e in resultado.erros" :key="e.linha">Linha {{ e.linha }}: {{ e.erro }}</li>
        </ul>
      </div>
    </Janela>

    <!-- Convite -->
    <Janela v-model="convidando" titulo="Convidar para a equipe" :sub="`O ${singular} se cadastra pelo site com este código e você aprova aqui.`">
      <div class="convite">
        <p class="codigo tp-mono">{{ codigo || '…' }}</p>
        <p class="tp-nota link">{{ linkConvite }}</p>
        <div class="tp-acoes">
          <button type="button" class="tp-botao" @click="copiar">{{ copiado ? 'Link copiado' : 'Copiar link' }}</button>
          <button type="button" class="tp-botao" @click="novoConvite">Gerar outro código</button>
        </div>
      </div>
    </Janela>
  </PaginaTransp>
</template>

<style scoped>
.cartoes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.cartao-membro {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 12px 14px;
  width: 100%;
  height: 100%;
  padding: 16px;
  border: 1px solid var(--color-borda);
  border-radius: 16px;
  background: var(--color-fundo);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: box-shadow 0.2s ease, transform 0.2s ease, border-color 0.2s ease;
}
.cartao-membro:hover,
.cartao-membro:focus-visible {
  border-color: var(--color-tinta);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.08);
  transform: translateY(-2px);
}
.cartao-membro .selos {
  grid-column: 1 / -1;
}
.avatar {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: linear-gradient(180deg, #2b2b2b 0%, #0d0d0d 100%);
  color: #fff;
  font-size: 15px;
  font-weight: 700;
}
.avatar.claro {
  background: var(--color-fundo-3);
  color: var(--color-tinta);
}
.quem {
  display: grid;
  min-width: 0;
}
.quem .tp-nota {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.selos {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.linha {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}
.linha .quem {
  flex: 1 1 200px;
}
.botoes {
  display: flex;
  gap: 6px;
}
.pedidos {
  border-color: var(--color-tinta);
}
.centro {
  justify-content: center;
}
.atividades {
  max-height: 320px;
  overflow-y: auto;
}
.atividades li {
  display: grid;
  gap: 2px;
}
.duas {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
}
.largo {
  grid-column: 1 / -1;
}
.passos {
  display: grid;
  gap: 14px;
  margin: 0;
  padding-left: 20px;
}
.passos li {
  display: grid;
  gap: 8px;
  justify-items: start;
}
.passos p {
  margin: 0;
}
.arquivo {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  cursor: pointer;
}
.arquivo input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}
.arquivo:focus-within .tp-botao {
  outline: 2px solid var(--color-tinta);
  outline-offset: 2px;
}
.previa {
  max-height: 240px;
}
.erros {
  margin: 8px 0 0;
  padding-left: 18px;
}
.convite {
  display: grid;
  justify-items: center;
  gap: 12px;
  text-align: center;
}
.codigo {
  margin: 0;
  padding: 16px 28px;
  border-radius: 16px;
  background: var(--color-fundo-2);
  font-size: 34px;
  font-weight: 700;
  letter-spacing: 0.2em;
}
.link {
  word-break: break-all;
}
</style>
