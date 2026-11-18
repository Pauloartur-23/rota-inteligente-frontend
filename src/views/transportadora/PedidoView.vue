<script setup lang="ts">
import Icone from '../../components/Icone.vue'
import { computed, reactive, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { api, type Membro, type Pedido, type Veiculo } from '../../api'
import { useIA } from '../../ia'
import { podeGerir, useSessao } from '../../stores/sessao'
import Janela from './Janela.vue'
import PaginaTransp from './PaginaTransp.vue'
import { useAtualizar } from './atualizar'

// Pedido na transportadora: ela designa o operador; o operador divide a carga em caminhões (rodízio:
// cada caminhão faz algumas voltas) e põe a placa e o motorista de cada um.
const id = Number(useRoute().params.id)
const { dados, erro, atualizar } = useAtualizar(
  async () => {
    const [pedido, equipe, frota] = await Promise.all([
      api.get<Pedido>(`/transportadora/pedidos/${id}`),
      api.get<Membro[]>('/transportadora/equipe'),
      api.get<Veiculo[]>('/transportadora/frota'),
    ])
    return { pedido, motoristas: equipe.filter((m) => m.perfil === 'motorista'), operadores: equipe.filter((m) => m.perfil === 'operador'), frota }
  },
  { pedido: null as Pedido | null, motoristas: [] as Membro[], operadores: [] as Membro[], frota: [] as Veiculo[] },
)
const p = computed(() => dados.value.pedido)
const gere = computed(() => podeGerir(useSessao().usuario)) // a transportadora designa, tira caminhão e troca
const pct = computed(() => (p.value ? Math.min(100, Math.round((p.value.dividido / p.value.toneladas) * 100)) : 0))
const capMedia = computed(() => (dados.value.frota.length ? dados.value.frota.reduce((s, v) => s + v.capacidadeToneladas, 0) / dados.value.frota.length : 37))
const viagens = computed(() => p.value?.cargas?.reduce((s, c) => s + c.voltas, 0) ?? 0)
const semMotorista = computed(() => p.value?.cargas?.filter((c) => !c.motorista).length ?? 0)
const semPlaca = computed(() => p.value?.cargas?.filter((c) => !c.placa).length ?? 0)

const falha = ref('')
const msg = ref('')
const ocupado = ref(false)
async function fazer(acao: () => Promise<unknown>, ok: string) {
  falha.value = msg.value = ''
  ocupado.value = true
  try {
    await acao()
    msg.value = ok
    await atualizar()
    return true
  } catch (e) {
    falha.value = (e as Error).message
    return false
  } finally {
    ocupado.value = false
  }
}

// ---------- Operador do pedido ----------
const operadorId = ref<number | null>(null)
async function designar() {
  const o = dados.value.operadores.find((x) => x.id === operadorId.value)
  await fazer(() => api.patch(`/transportadora/pedidos/${id}/operador`, { operadorId: operadorId.value }), o ? `${o.nome} agora cuida deste pedido.` : 'Pedido sem operador.')
}

// ---------- Rodízio ----------
const montando = ref(false)
const rod = reactive({ caminhoes: 3, voltas: 1, inicio: '', horasPorVolta: 6 })
// IA: sugere caminhões, voltas e saída olhando a frota, os motoristas, o prazo e as janelas cheias do terminal
const { ligada: iaLigada } = useIA()
const sugerindo = ref(false)
const motivoIA = ref('')
async function sugerirComIA() {
  falha.value = motivoIA.value = ''
  sugerindo.value = true
  try {
    const r = await api.post<{ caminhoes: number; voltas: number; inicio: string; horasPorVolta: number; motivo: string }>(`/ia/rodizio/${id}`, {})
    Object.assign(rod, { caminhoes: r.caminhoes, voltas: r.voltas, inicio: r.inicio, horasPorVolta: r.horasPorVolta })
    motivoIA.value = r.motivo || 'Sugestão da IA. Confira antes de montar.'
  } catch (e) {
    falha.value = (e as Error).message
  } finally {
    sugerindo.value = false
  }
}
const porVolta = computed(() => (p.value && rod.caminhoes > 0 && rod.voltas > 0 ? Math.ceil((p.value.falta / (rod.caminhoes * rod.voltas)) * 100) / 100 : 0))
const passoMin = computed(() => Math.round((rod.horasPorVolta * 60) / Math.max(1, rod.caminhoes)))
function abrirRodizio() {
  const falta = p.value?.falta ?? 0
  const n = Math.max(1, Math.ceil(falta / capMedia.value))
  const amanha = new Date(Date.now() + 86_400_000)
  amanha.setHours(6, 0, 0, 0)
  const pad = (x: number) => String(x).padStart(2, '0')
  Object.assign(rod, {
    caminhoes: Math.min(n, Math.max(1, dados.value.frota.length || n)),
    voltas: dados.value.frota.length && n > dados.value.frota.length ? Math.ceil(n / dados.value.frota.length) : 1,
    inicio: `${amanha.getFullYear()}-${pad(amanha.getMonth() + 1)}-${pad(amanha.getDate())}T06:00`,
    horasPorVolta: p.value?.horasPorVolta ?? 6,
  })
  falha.value = ''
  montando.value = true
}
async function montar() {
  const ok = await fazer(() => api.post(`/transportadora/pedidos/${id}/rodizio`, rod), `Rodízio montado: ${rod.caminhoes} caminhões × ${rod.voltas} voltas, ${porVolta.value.toLocaleString('pt-BR')} t por viagem. Agora ponha a placa e o motorista de cada um.`)
  if (ok) montando.value = false
}

// ---------- Um caminhão avulso ----------
const dividindo = ref(false)
const nova = reactive({ placa: '', motoristaId: null as number | null, toneladas: 37, voltas: 1, data: '' })
function abrirDivisao() {
  const v = dados.value.frota[0]
  Object.assign(nova, { placa: v?.placa ?? '', motoristaId: null, toneladas: Math.min(v?.capacidadeToneladas ?? 37, p.value?.falta ?? 37), voltas: 1, data: '' })
  falha.value = ''
  dividindo.value = true
}
function escolherVeiculo() {
  const v = dados.value.frota.find((x) => x.placa === nova.placa)
  if (v && p.value) nova.toneladas = Math.min(v.capacidadeToneladas, p.value.falta)
}
async function salvar() {
  const ok = await fazer(() => api.post(`/transportadora/pedidos/${id}/cargas`, nova), `Caminhão ${nova.placa.toUpperCase()} incluído.`)
  if (ok) dividindo.value = false
}

// ---------- Placa e motorista de cada caminhão ----------
type Carga = NonNullable<Pedido['cargas']>[number]
const placas = reactive<Record<number, string>>({})
const motoristas = reactive<Record<number, number | null>>({})
// os seletores começam no valor salvo (e não em branco); só mudam quando o valor salvo muda, para a
// atualização automática não apagar o que a pessoa está escolhendo
watch(() => dados.value.pedido?.operador?.id ?? null, (o) => (operadorId.value = o), { immediate: true })
watch(
  () => dados.value.pedido?.cargas,
  (cargas) => {
    for (const c of cargas ?? []) if (!(c.id in motoristas)) motoristas[c.id] = c.motorista?.id ?? null
  },
  { immediate: true },
)
// com placa e motorista o servidor já calcula a rota, a janela e a fila de cada volta
type Agendou = { agendadas?: number; aviso?: string }
const texto = (r: Agendou, base: string) =>
  r.aviso ? `${base} Não deu para calcular a rota: ${r.aviso}` : r.agendadas ? `${base} Rota, janela e fila calculadas para ${r.agendadas} ${r.agendadas > 1 ? 'voltas' : 'volta'}.` : `${base} A rota é calculada quando o caminhão tiver placa e motorista.`
let ultima: Agendou = {}
const patch = async (c: Carga, corpo: object) => (ultima = await api.patch<Agendou>(`/transportadora/pedidos/${id}/cargas/${c.id}`, corpo))
async function porPlaca(c: Carga) {
  const ok = await fazer(() => patch(c, { placa: placas[c.id] }), '')
  if (ok) msg.value = texto(ultima, `Caminhão ${placas[c.id]?.toUpperCase()} posto.`)
}
async function porMotorista(c: Carga) {
  const m = dados.value.motoristas.find((x) => x.id === motoristas[c.id])
  const ok = await fazer(() => patch(c, { motoristaId: motoristas[c.id] ?? null }), '')
  if (ok) msg.value = m ? texto(ultima, `${m.nome} vai no caminhão ${c.placa || 'sem placa'}.`) : 'Motorista retirado: a rota deste caminhão foi desfeita.'
}
const saidaDe = (c: Carga) => c.agendamentos?.[0]
async function tirar(c: Carga) {
  if (!confirm(`Tirar o caminhão ${c.placa || 'sem placa'} (${c.toneladas} t × ${c.voltas}) deste pedido?`)) return
  await fazer(() => api.del(`/transportadora/pedidos/${id}/cargas/${c.id}`), `Caminhão ${c.placa || 'sem placa'} retirado.`)
}
const quando = (d: string | null) => (d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—')
</script>

<template>
  <PaginaTransp :titulo="p ? `Pedido ${p.codigo}` : 'Pedido'">
    <template #sub><RouterLink to="/transportadora/pedidos" class="tp-link"><Icone nome="arrow-small-left" class="align-middle" /> Todos os pedidos</RouterLink></template>
    <template v-if="p && p.falta > 0" #acoes>
      <button type="button" class="tp-botao" @click="abrirRodizio">Montar rodízio</button>
      <button type="button" class="tp-botao-linha" @click="abrirDivisao">+ Um caminhão</button>
    </template>

    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
    <p v-if="msg" role="status" class="tp-aviso">{{ msg }}</p>
    <p v-if="falha && !dividindo && !montando" role="alert" class="tp-erro">{{ falha }}</p>

    <template v-if="p">
      <div class="tp-grade g3">
        <section class="tp-cartao" aria-labelledby="t-ped">
          <h2 id="t-ped">Pedido</h2>
          <dl class="tp-dados">
            <div><dt>Cliente</dt><dd>{{ p.cliente }}</dd></div>
            <div v-if="p.codigoCliente"><dt>Código do cliente</dt><dd class="tp-mono">{{ p.codigoCliente }}</dd></div>
            <div><dt>Operação</dt><dd>{{ p.tipoOperacao === 'exportacao' ? 'Exportação' : 'Importação' }} de {{ p.produto.toLowerCase() }}</dd></div>
            <div v-if="p.terminal"><dt>Terminal</dt><dd>{{ p.terminal }}</dd></div>
            <div><dt>Origem</dt><dd>{{ p.origem }}</dd></div>
            <div><dt>Navio</dt><dd>{{ p.navio ?? '—' }}</dd></div>
            <div><dt>Prazo</dt><dd class="tp-num">{{ p.prazo ? new Date(p.prazo).toLocaleDateString('pt-BR') : '—' }}</dd></div>
          </dl>
        </section>

        <section class="tp-cartao divisao" aria-labelledby="t-div">
          <h2 id="t-div">Divisão da carga</h2>
          <div class="anel" :style="{ '--p': pct }" role="img" :aria-label="`${pct}% da carga dividida`">
            <span><strong class="tp-num">{{ pct }}%</strong><small>dividido</small></span>
          </div>
          <dl class="tp-dados">
            <div><dt>Total</dt><dd class="tp-num">{{ p.toneladas.toLocaleString('pt-BR') }} t</dd></div>
            <div><dt>Planejado</dt><dd class="tp-num">{{ p.dividido.toLocaleString('pt-BR') }} t em {{ viagens }} viagens</dd></div>
            <div><dt>Falta dividir</dt><dd class="tp-num">{{ p.falta.toLocaleString('pt-BR') }} t</dd></div>
          </dl>
        </section>

        <section class="tp-cartao" aria-labelledby="t-op">
          <h2 id="t-op">Operador do pedido</h2>
          <template v-if="gere">
            <p class="tp-nota">Quem você designar vê este pedido na lista dele e divide a carga nos caminhões.</p>
            <form class="tp-form atribuir" @submit.prevent="designar">
              <select v-model="operadorId" aria-label="Operador">
                <option :value="null">Sem operador</option>
                <option v-for="o in dados.operadores" :key="o.id" :value="o.id">{{ o.nome }}</option>
              </select>
              <button class="tp-botao" :disabled="ocupado">Designar</button>
            </form>
            <p class="tp-nota">Agora: <strong>{{ p.operador?.nome ?? 'ninguém' }}</strong></p>
            <p v-if="!dados.operadores.length" class="tp-nota">Cadastre operadores em <RouterLink to="/transportadora/operadores" class="tp-link">Operadores</RouterLink>.</p>
          </template>
          <template v-else>
            <p class="grande-nome">{{ p.operador?.nome ?? '—' }}</p>
            <p class="tp-nota">A transportadora designou você para este pedido. {{ semPlaca }} caminhões sem placa, {{ semMotorista }} sem motorista.</p>
          </template>
        </section>
      </div>

      <section class="tp-secao" aria-labelledby="t-cam">
        <h2 id="t-cam">Caminhões do pedido <small>{{ p.cargas?.length ?? 0 }} · {{ viagens }} viagens</small></h2>
        <div v-if="!p.cargas?.length" class="tp-vazio">
          <p>Nenhum caminhão ainda. Monte o rodízio: quantos caminhões e quantas voltas cada um faz.</p>
          <button type="button" class="tp-botao" @click="abrirRodizio">Montar rodízio</button>
        </div>
        <div v-else class="tp-tabela">
          <table>
            <thead><tr><th>Ordem</th><th>Placa</th><th>Motorista</th><th>Por viagem</th><th>Voltas</th><th>1ª volta</th><th>Fila no terminal</th><th><span class="sr-only">Ações</span></th></tr></thead>
            <tbody>
              <tr v-for="(c, i) in p.cargas" :key="c.id">
                <td class="tp-num">{{ i + 1 }}º</td>
                <td>
                  <span v-if="c.placa" class="tp-mono">{{ c.placa }}</span>
                  <form v-else class="mini" @submit.prevent="porPlaca(c)">
                    <input v-model="placas[c.id]" required list="frota" maxlength="8" placeholder="ABC1D23" autocapitalize="characters" :aria-label="`Placa do caminhão ${i + 1}`" />
                    <button class="tp-botao peq" :disabled="ocupado">Pôr</button>
                  </form>
                </td>
                <td>
                  <span v-if="c.motorista && !gere">{{ c.motorista.nome }}</span>
                  <form v-else class="mini" @submit.prevent="porMotorista(c)">
                    <select v-model="motoristas[c.id]" :aria-label="`Motorista do caminhão ${i + 1}`">
                      <option :value="null" :disabled="!gere">{{ c.motorista ? 'Sem motorista' : 'Escolher…' }}</option>
                      <option v-for="m in dados.motoristas" :key="m.id" :value="m.id">{{ m.nome }}</option>
                    </select>
                    <button class="tp-botao peq" :disabled="ocupado || (!c.motorista && !motoristas[c.id])">{{ c.motorista ? 'Trocar' : 'Pôr' }}</button>
                  </form>
                </td>
                <td class="tp-num">{{ c.toneladas.toLocaleString('pt-BR') }} t</td>
                <td class="tp-num">{{ c.voltas }}</td>
                <td class="tp-num">
                  <template v-if="saidaDe(c)">sai {{ quando(saidaDe(c)!.saidaSugerida) }}<br /><small class="tp-fraco">chega {{ quando(saidaDe(c)!.chegadaPrevista).slice(-5) }} · {{ Math.round(saidaDe(c)!.distanciaKm) }} km</small></template>
                  <template v-else>{{ quando(c.data) }}<br /><small class="tp-fraco">planejada</small></template>
                </td>
                <td class="tp-num">
                  <template v-if="c.agendamentos?.length">{{ c.agendamentos.map((x) => `${x.fila.posicao}º`).join(' · ') }}<br /><small class="tp-fraco">de {{ c.agendamentos[0].fila.total }} no dia</small></template>
                  <span v-else class="tp-fraco">—</span>
                </td>
                <td class="direita"><button v-if="gere" type="button" class="tp-botao-linha peq" :aria-label="`Tirar o caminhão ${i + 1}`" @click="tirar(c)">Tirar</button></td>
              </tr>
            </tbody>
          </table>
          <datalist id="frota">
            <option v-for="v in dados.frota" :key="v.id" :value="v.placa">{{ v.tipo }} · {{ v.capacidadeToneladas }} t</option>
          </datalist>
        </div>
      </section>
    </template>

    <Janela v-model="montando" titulo="Montar rodízio" :sub="p ? `Faltam ${p.falta.toLocaleString('pt-BR')} t. Cada caminhão faz algumas voltas até completar.` : ''">
      <div v-if="iaLigada" class="ia ia-linha">
        <button type="button" class="tp-botao-linha peq" :disabled="sugerindo" @click="sugerirComIA">{{ sugerindo ? 'Pensando…' : '✦ Sugerir com IA' }}</button>
        <span v-if="motivoIA" class="tp-nota" role="status">{{ motivoIA }}</span>
      </div>
      <form class="tp-form duas" @submit.prevent="montar">
        <label class="tp-campo">Caminhões <input v-model.number="rod.caminhoes" type="number" min="1" max="300" required /></label>
        <label class="tp-campo">Voltas de cada um <input v-model.number="rod.voltas" type="number" min="1" max="50" required /></label>
        <label class="tp-campo">Primeira saída <input v-model="rod.inicio" type="datetime-local" required /></label>
        <label class="tp-campo">Horas por volta <input v-model.number="rod.horasPorVolta" type="number" min="0.5" max="72" step="0.5" required /></label>
        <div class="conta largo" aria-live="polite">
          <div><strong class="tp-num">{{ rod.caminhoes * rod.voltas }}</strong><small>viagens</small></div>
          <div><strong class="tp-num">{{ porVolta.toLocaleString('pt-BR') }} t</strong><small>por viagem</small></div>
          <div><strong class="tp-num">{{ passoMin }} min</strong><small>entre as saídas</small></div>
        </div>
        <p v-if="porVolta > capMedia" class="tp-erro largo">{{ porVolta.toLocaleString('pt-BR') }} t por viagem passa da capacidade média ({{ Math.round(capMedia) }} t): aumente os caminhões ou as voltas.</p>
        <p class="tp-nota largo">Ex.: 90 viagens podem ser 90 caminhões numa volta ou 30 caminhões em 3 voltas. As saídas ficam espaçadas para não chegarem todos juntos; depois você põe a placa e o motorista de cada caminhão.</p>
        <p v-if="falha" role="alert" class="tp-erro largo">{{ falha }}</p>
        <div class="largo"><button class="tp-botao" :disabled="ocupado">{{ ocupado ? 'Montando…' : 'Montar rodízio' }}</button></div>
      </form>
    </Janela>

    <Janela v-model="dividindo" titulo="Incluir um caminhão" :sub="p ? `Faltam ${p.falta.toLocaleString('pt-BR')} t para dividir.` : ''">
      <form class="tp-form duas" @submit.prevent="salvar">
        <label class="tp-campo">
          Caminhão (placa)
          <input v-model="nova.placa" required list="frota" maxlength="8" placeholder="ABC1D23" autocapitalize="characters" @change="escolherVeiculo" />
        </label>
        <label class="tp-campo">
          Motorista
          <select v-model="nova.motoristaId">
            <option :value="null">Escolher depois</option>
            <option v-for="m in dados.motoristas" :key="m.id" :value="m.id">{{ m.nome }}{{ m.dados.cnhCategoria ? ` · CNH ${m.dados.cnhCategoria}` : '' }}</option>
          </select>
        </label>
        <label class="tp-campo">Toneladas por viagem <input v-model.number="nova.toneladas" type="number" min="0.5" step="0.5" required /></label>
        <label class="tp-campo">Voltas <input v-model.number="nova.voltas" type="number" min="1" max="50" required /></label>
        <label class="tp-campo largo">Primeira saída <input v-model="nova.data" type="datetime-local" /></label>
        <p v-if="falha" role="alert" class="tp-erro largo">{{ falha }}</p>
        <div class="largo"><button class="tp-botao" :disabled="ocupado">{{ ocupado ? 'Salvando…' : 'Incluir no pedido' }}</button></div>
      </form>
    </Janela>
  </PaginaTransp>
</template>

<style scoped>
.divisao {
  justify-items: center;
}
.divisao h2,
.divisao .tp-dados {
  justify-self: stretch;
}
.anel {
  display: grid;
  place-items: center;
  width: 132px;
  height: 132px;
  border-radius: 50%;
  background: conic-gradient(var(--color-tinta) calc(var(--p) * 1%), var(--color-fundo-3) 0);
}
.anel span {
  display: grid;
  place-items: center;
  width: 104px;
  height: 104px;
  border-radius: 50%;
  background: var(--color-fundo);
  line-height: 1.1;
}
.anel strong {
  font-size: 26px;
}
.anel small {
  color: var(--color-tinta-2);
  font-size: 12px;
}
.grande-nome {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
}
.atribuir {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.atribuir select {
  flex: 1;
  min-width: 160px;
}
.mini {
  display: flex;
  gap: 6px;
  align-items: center;
}
.mini input,
.mini select {
  width: 130px;
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--color-borda);
  border-radius: 10px;
  background: var(--color-fundo);
  font: inherit;
  font-size: 13px;
}
.conta {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  padding: 14px;
  border-radius: 14px;
  background: var(--color-tinta);
  color: #fff;
}
.conta div {
  display: grid;
}
.conta strong {
  font-size: 20px;
}
.conta small {
  color: #bdbdbd;
  font-size: 12px;
}
.duas {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
}
.largo {
  grid-column: 1 / -1;
}
.direita {
  text-align: right;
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
