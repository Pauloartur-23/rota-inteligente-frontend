<script setup lang="ts">
// Pedidos do cliente: ele cadastra com o código que já tem (do navio/booking) e os dados da carga.
// O terminal valida; ao liberar, o sistema gera o PED-XXXXX, que vai por email e que o cliente passa
// para a transportadora que contratar.
import { computed, reactive, ref } from 'vue'
import { api, type PedidoDoCliente } from '../../api'
import { useIA } from '../../ia'
import Janela from '../transportadora/Janela.vue'
import PaginaTransp from '../transportadora/PaginaTransp.vue'
import { useAtualizar } from '../transportadora/atualizar'

const { dados, erro, atualizar } = useAtualizar(
  async () => {
    const [pedidos, terminais] = await Promise.all([api.get<PedidoDoCliente[]>('/cliente/pedidos'), api.get<{ id: number; nome: string }[]>('/pedidos/terminais')])
    return { pedidos, terminais }
  },
  { pedidos: [] as PedidoDoCliente[], terminais: [] as { id: number; nome: string }[] },
)

const STATUS = { aguardando: 'Aguardando o terminal', liberado: 'Liberado', recusado: 'Recusado' } as const
const conta = computed(() => {
  const n = { aguardando: 0, liberado: 0, recusado: 0 }
  for (const p of dados.value.pedidos) n[p.status]++
  return n
})
const filtro = ref<'' | PedidoDoCliente['status']>('')
const lista = computed(() => dados.value.pedidos.filter((p) => !filtro.value || p.status === filtro.value))
const levado = (p: PedidoDoCliente) => p.cargas.reduce((s, c) => s + c.toneladas * c.voltas, 0)
// viagens já com rota e janela no terminal, e a próxima chegada ao porto
const agendadas = (p: PedidoDoCliente) => p.cargas.flatMap((c) => c.agendamentos.map((a) => a.chegadaPrevista)).sort()
const proxima = (p: PedidoDoCliente) => agendadas(p).find((d) => +new Date(d) > Date.now())
const dataHora = (d: string) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

// Novo pedido
const abrindo = ref(false)
// IA: o cliente cola o texto do pedido (email, booking) e ela preenche o formulário; ele confere e envia
const { ligada: iaLigada } = useIA()
const textoIA = ref('')
const lendoIA = ref(false)
const notaIA = ref('')
async function preencherComIA() {
  falha.value = notaIA.value = ''
  lendoIA.value = true
  try {
    const r = await api.post<Partial<Record<string, string | number | null>> & { terminalId: number | null }>('/ia/pedido', { texto: textoIA.value })
    const vazios: string[] = []
    for (const k of ['codigoCliente', 'produto', 'navio', 'origem', 'prazo'] as const) if (r[k]) (form as Record<string, unknown>)[k] = String(r[k]); else vazios.push(k)
    if (r.tipoOperacao === 'exportacao' || r.tipoOperacao === 'importacao') form.tipoOperacao = r.tipoOperacao
    if (typeof r.toneladas === 'number') form.toneladas = r.toneladas
    else vazios.push('toneladas')
    if (r.terminalId) form.terminalId = r.terminalId
    const nomes: Record<string, string> = { codigoCliente: 'código', produto: 'produto', navio: 'navio', origem: 'origem', prazo: 'prazo', toneladas: 'toneladas' }
    notaIA.value = vazios.length ? `Preenchido. Não achei no texto: ${vazios.map((k) => nomes[k]).join(', ')}. Confira antes de enviar.` : 'Preenchido. Confira antes de enviar.'
  } catch (e) {
    falha.value = (e as Error).message
  } finally {
    lendoIA.value = false
  }
}
const vazio = () => ({ codigoCliente: '', tipoOperacao: 'exportacao', produto: '', toneladas: null as number | null, navio: '', terminalId: null as number | null, origem: '', prazo: '' })
const form = reactive(vazio())
const falha = ref('')
const msg = ref('')
const enviando = ref(false)
function novo() {
  Object.assign(form, vazio(), { terminalId: dados.value.terminais[0]?.id ?? null })
  falha.value = ''
  abrindo.value = true
}
async function enviar() {
  falha.value = msg.value = ''
  enviando.value = true
  try {
    await api.post('/cliente/pedidos', form)
    msg.value = `Pedido ${form.codigoCliente} enviado ao terminal. Quando ele liberar, o código PED chega no seu email.`
    abrindo.value = false
    await atualizar()
  } catch (e) {
    falha.value = (e as Error).message
  } finally {
    enviando.value = false
  }
}
const copiado = ref('')
async function copiar(c: string) {
  await navigator.clipboard?.writeText(c).catch(() => {})
  copiado.value = c
  setTimeout(() => (copiado.value = ''), 1500)
}
const dia = (d: string | null) => (d ? new Date(d).toLocaleDateString('pt-BR') : '—')
</script>

<template>
  <PaginaTransp titulo="Meus pedidos" sub="Cadastre o pedido com o seu código. O terminal valida e libera com um código PED para a transportadora.">
    <template #acoes>
      <button type="button" class="tp-botao" @click="novo">+ Novo pedido</button>
    </template>

    <p v-if="msg" role="status" class="tp-aviso">{{ msg }}</p>
    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>

    <ol class="passos tp-cartao" aria-label="Como funciona">
      <li><strong>1. Você cadastra</strong><span>com o código que já tem e os dados da carga</span></li>
      <li><strong>2. O terminal valida</strong><span>e libera com um código PED, que chega no seu email</span></li>
      <li><strong>3. Você passa o PED</strong><span>para a transportadora que contratar levar a carga</span></li>
    </ol>

    <section class="tp-secao" aria-labelledby="t-lista">
      <h2 id="t-lista">Pedidos <small>{{ dados.pedidos.length }}</small></h2>
      <div class="tp-chips" role="group" aria-label="Filtrar por situação">
        <button type="button" class="tp-chip" :aria-pressed="!filtro" @click="filtro = ''">Todos <span class="n">{{ dados.pedidos.length }}</span></button>
        <button v-for="(r, s) in STATUS" :key="s" type="button" class="tp-chip" :aria-pressed="filtro === s" @click="filtro = filtro === s ? '' : s">
          {{ r }} <span class="n">{{ conta[s] }}</span>
        </button>
      </div>

      <div v-if="!lista.length" class="tp-vazio">
        <p>{{ dados.pedidos.length ? 'Nenhum pedido nesta situação.' : 'Você ainda não cadastrou pedidos.' }}</p>
        <button v-if="!dados.pedidos.length" type="button" class="tp-botao" @click="novo">+ Novo pedido</button>
      </div>
      <ul v-else class="cartoes">
        <li v-for="p in lista" :key="p.id" class="tp-cartao pedido">
          <div class="cabeca">
            <span class="tp-mono">{{ p.codigoCliente }}</span>
            <span class="tp-selo" :class="p.status === 'liberado' ? 'concluido' : p.status === 'recusado' ? 'alerta' : 'neutro'">{{ STATUS[p.status] }}</span>
          </div>
          <p class="titulo">{{ p.tipoOperacao === 'exportacao' ? 'Exportação' : 'Importação' }} de {{ p.produto.toLowerCase() }} · {{ p.toneladas.toLocaleString('pt-BR') }} t</p>
          <dl class="tp-dados">
            <div><dt>Terminal</dt><dd>{{ p.terminal ?? '—' }}</dd></div>
            <div><dt>Navio</dt><dd>{{ p.navio ?? '—' }}</dd></div>
            <div><dt>Origem</dt><dd>{{ p.origem }}</dd></div>
            <div><dt>Prazo</dt><dd class="tp-num">{{ dia(p.prazo) }}</dd></div>
            <div v-if="p.transportadora"><dt>Transportadora</dt><dd>{{ p.transportadora }}</dd></div>
            <div v-if="p.cargas.length"><dt>Planejado</dt><dd class="tp-num">{{ levado(p).toLocaleString('pt-BR') }} de {{ p.toneladas.toLocaleString('pt-BR') }} t</dd></div>
            <div v-if="agendadas(p).length"><dt>Viagens agendadas</dt><dd class="tp-num">{{ agendadas(p).length }}<template v-if="proxima(p)"> · próxima chega {{ dataHora(proxima(p)!) }}</template></dd></div>
          </dl>
          <div v-if="p.codigo" class="ped">
            <span><small>Código para a transportadora</small><strong class="tp-mono">{{ p.codigo }}</strong></span>
            <button type="button" class="tp-botao-linha peq" @click="copiar(p.codigo)">{{ copiado === p.codigo ? 'Copiado' : 'Copiar' }}</button>
          </div>
          <p v-else-if="p.status === 'recusado'" class="tp-nota"><strong>Motivo:</strong> {{ p.motivoRecusa }}</p>
          <p v-else class="tp-nota">Enviado em {{ dia(p.criadoEm) }}. O código PED aparece aqui quando o terminal liberar.</p>
        </li>
      </ul>
    </section>

    <Janela v-model="abrindo" titulo="Novo pedido" sub="Use o código que você já tem para este pedido (do navio ou do booking).">
      <div v-if="iaLigada" class="ia">
        <label class="tp-campo">
          Tem o pedido por escrito? Cole aqui e a IA preenche
          <textarea v-model="textoIA" rows="3" maxlength="4000" placeholder="Ex.: Booking BK-2026-0142, 370 t de milho, navio MV Atlântico, saindo de Mafra, entregar até 10/12 no Terminal Babitonga." />
        </label>
        <div class="ia-linha">
          <button type="button" class="tp-botao-linha peq" :disabled="lendoIA || textoIA.trim().length < 10" @click="preencherComIA">{{ lendoIA ? 'Lendo…' : '✦ Preencher com IA' }}</button>
          <span v-if="notaIA" class="tp-nota" role="status">{{ notaIA }}</span>
        </div>
      </div>
      <form class="tp-form duas" @submit.prevent="enviar">
        <label class="tp-campo">Seu código do pedido <input v-model="form.codigoCliente" required maxlength="40" placeholder="Ex.: BK-2026-0142" /></label>
        <label class="tp-campo">
          Operação
          <select v-model="form.tipoOperacao">
            <option value="exportacao">Exportação</option>
            <option value="importacao">Importação</option>
          </select>
        </label>
        <label class="tp-campo">Produto <input v-model="form.produto" required maxlength="80" placeholder="Ex.: Soja em grão" /></label>
        <label class="tp-campo">Toneladas <input v-model.number="form.toneladas" type="number" min="1" step="0.5" required /></label>
        <label class="tp-campo">
          Terminal
          <select v-model="form.terminalId" required>
            <option v-for="t in dados.terminais" :key="t.id" :value="t.id">{{ t.nome }}</option>
          </select>
        </label>
        <label class="tp-campo">Navio <input v-model="form.navio" maxlength="80" placeholder="Se já souber" /></label>
        <label class="tp-campo">{{ form.tipoOperacao === 'exportacao' ? 'Origem da carga (cidade)' : 'Destino da carga (cidade)' }} <input v-model="form.origem" required maxlength="120" /></label>
        <label class="tp-campo">Prazo <input v-model="form.prazo" type="date" /></label>
        <p v-if="falha" role="alert" class="tp-erro largo">{{ falha }}</p>
        <div class="largo"><button class="tp-botao" :disabled="enviando">{{ enviando ? 'Enviando…' : 'Enviar ao terminal' }}</button></div>
      </form>
    </Janela>
  </PaginaTransp>
</template>

<style scoped>
.passos {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
  gap: 16px;
  margin: 0;
  list-style: none;
}
.passos li {
  display: grid;
  gap: 4px;
}
.passos span {
  color: var(--color-tinta-2);
  font-size: 14px;
}
.cartoes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.pedido {
  align-content: start;
}
.cabeca {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.titulo {
  margin: 0;
  font-weight: 600;
}
.ped {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 14px;
  background: var(--color-tinta);
  color: #fff;
}
.ped span {
  display: grid;
}
.ped small {
  color: #bdbdbd;
  font-size: 12px;
}
.ped strong {
  font-size: 20px;
  letter-spacing: 0.04em;
}
.ped .tp-botao-linha {
  background: #fff;
  color: var(--color-tinta);
}
.duas {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
}
.largo {
  grid-column: 1 / -1;
}

.ia {
  display: grid;
  gap: 8px;
  padding: 14px;
  border: 1.5px dashed var(--color-borda);
  border-radius: 14px;
  background: var(--color-fundo-2);
}
.ia textarea {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--color-borda);
  border-radius: 12px;
  background: var(--color-fundo);
  font: inherit;
  font-size: 14px;
  resize: vertical;
}
.ia-linha {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
</style>
