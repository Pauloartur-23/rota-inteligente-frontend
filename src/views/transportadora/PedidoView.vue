<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { api, type Membro, type Pedido, type Veiculo } from '../../api'
import { podeGerir, useSessao } from '../../stores/sessao'
import Janela from './Janela.vue'
import PaginaTransp from './PaginaTransp.vue'
import { useAtualizar } from './atualizar'

// Divisão da carga de um pedido: cada linha é um caminhão com o motorista designado e as toneladas.
const id = Number(useRoute().params.id)
const { dados, erro, atualizar } = useAtualizar(
  async () => {
    const [pedido, equipe, frota] = await Promise.all([
      api.get<Pedido>(`/transportadora/pedidos/${id}`),
      api.get<Membro[]>('/transportadora/equipe'),
      api.get<Veiculo[]>('/transportadora/frota'),
    ])
    return { pedido, motoristas: equipe.filter((m) => m.perfil === 'motorista'), frota }
  },
  { pedido: null as Pedido | null, motoristas: [] as Membro[], frota: [] as Veiculo[] },
)
const p = computed(() => dados.value.pedido)
const gere = computed(() => podeGerir(useSessao().usuario)) // só a transportadora tira caminhão do pedido
const pct = computed(() => (p.value ? Math.min(100, Math.round((p.value.dividido / p.value.toneladas) * 100)) : 0))
// quantos caminhões ainda faltam, pela capacidade média da frota (ou 37 t, a carreta padrão)
const capMedia = computed(() => (dados.value.frota.length ? dados.value.frota.reduce((s, v) => s + v.capacidadeToneladas, 0) / dados.value.frota.length : 37))

const dividindo = ref(false)
const nova = reactive({ placa: '', motoristaId: null as number | null, toneladas: 37, data: '' })
const falha = ref('')
const msg = ref('')
const ocupado = ref(false)
function abrirDivisao() {
  const v = dados.value.frota[0]
  Object.assign(nova, { placa: v?.placa ?? '', motoristaId: null, toneladas: Math.min(v?.capacidadeToneladas ?? 37, p.value?.falta ?? 37), data: '' })
  falha.value = ''
  dividindo.value = true
}
function escolherVeiculo() {
  const v = dados.value.frota.find((x) => x.placa === nova.placa)
  if (v && p.value) nova.toneladas = Math.min(v.capacidadeToneladas, p.value.falta)
}
async function salvar() {
  falha.value = msg.value = ''
  ocupado.value = true
  try {
    await api.post(`/transportadora/pedidos/${id}/cargas`, nova)
    msg.value = `Caminhão ${nova.placa.toUpperCase()} incluído com ${nova.toneladas} t.`
    dividindo.value = false
    await atualizar()
  } catch (e) {
    falha.value = (e as Error).message
  } finally {
    ocupado.value = false
  }
}
async function tirar(c: NonNullable<Pedido['cargas']>[number]) {
  if (!confirm(`Tirar o caminhão ${c.placa} (${c.toneladas} t) deste pedido?`)) return
  await api.del(`/transportadora/pedidos/${id}/cargas/${c.id}`).catch((e) => (falha.value = e.message))
  msg.value = `Caminhão ${c.placa} retirado.`
  await atualizar()
}
</script>

<template>
  <PaginaTransp :titulo="p ? `Pedido ${p.codigo}` : 'Pedido'">
    <template #sub><RouterLink to="/transportadora/pedidos" class="tp-link">← Todos os pedidos</RouterLink></template>
    <template v-if="p && p.falta > 0" #acoes>
      <button type="button" class="tp-botao" @click="abrirDivisao">+ Incluir caminhão</button>
    </template>

    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
    <p v-if="msg" role="status" class="tp-aviso">{{ msg }}</p>
    <p v-if="falha && !dividindo" role="alert" class="tp-erro">{{ falha }}</p>

    <template v-if="p">
      <div class="tp-grade g3">
        <section class="tp-cartao" aria-labelledby="t-ped">
          <h2 id="t-ped">Pedido</h2>
          <dl class="tp-dados">
            <div><dt>Cliente</dt><dd>{{ p.cliente }}</dd></div>
            <div><dt>Operação</dt><dd>{{ p.tipoOperacao === 'exportacao' ? 'Exportação' : 'Importação' }} de {{ p.produto.toLowerCase() }}</dd></div>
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
            <div><dt>Em caminhões</dt><dd class="tp-num">{{ p.dividido.toLocaleString('pt-BR') }} t</dd></div>
            <div><dt>Falta dividir</dt><dd class="tp-num">{{ p.falta.toLocaleString('pt-BR') }} t</dd></div>
          </dl>
        </section>

        <section class="tp-cartao" aria-labelledby="t-est">
          <h2 id="t-est">Estimativa</h2>
          <p class="grande tp-num">{{ Math.ceil(p.falta / capMedia) }}</p>
          <p class="tp-nota">caminhões ainda, pela capacidade média de {{ Math.round(capMedia) }} t{{ dados.frota.length ? ' da sua frota' : ' (carreta padrão)' }}.</p>
          <p class="tp-nota">{{ p.cargas?.filter((c) => !c.motorista).length ?? 0 }} caminhões ainda sem motorista.</p>
        </section>
      </div>

      <section class="tp-secao" aria-labelledby="t-cam">
        <h2 id="t-cam">Caminhões do pedido <small>{{ p.cargas?.length ?? 0 }}</small></h2>
        <div v-if="!p.cargas?.length" class="tp-vazio">
          <p>Nenhum caminhão ainda. Inclua os caminhões e escolha o motorista de cada um.</p>
          <button type="button" class="tp-botao" @click="abrirDivisao">+ Incluir caminhão</button>
        </div>
        <div v-else class="tp-tabela">
          <table>
            <thead><tr><th>#</th><th>Placa</th><th>Motorista</th><th>Toneladas</th><th>Data</th><th><span class="sr-only">Ações</span></th></tr></thead>
            <tbody>
              <tr v-for="(c, i) in p.cargas" :key="c.id">
                <td class="tp-num">{{ i + 1 }}</td>
                <td class="tp-mono">{{ c.placa }}</td>
                <td :class="{ 'tp-fraco': !c.motorista }">{{ c.motorista?.nome ?? 'Sem motorista' }}</td>
                <td class="tp-num">{{ c.toneladas.toLocaleString('pt-BR') }} t</td>
                <td class="tp-num">{{ c.data ? new Date(c.data).toLocaleDateString('pt-BR') : '—' }}</td>
                <td class="direita"><button v-if="gere" type="button" class="tp-botao peq" :aria-label="`Tirar o caminhão ${c.placa}`" @click="tirar(c)">Tirar</button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <Janela v-model="dividindo" titulo="Incluir caminhão" :sub="p ? `Faltam ${p.falta.toLocaleString('pt-BR')} t para dividir.` : ''">
      <form class="tp-form duas" @submit.prevent="salvar">
        <label class="tp-campo">
          Caminhão (placa)
          <input v-model="nova.placa" required list="frota" maxlength="8" placeholder="ABC1D23" autocapitalize="characters" @change="escolherVeiculo" />
          <datalist id="frota">
            <option v-for="v in dados.frota" :key="v.id" :value="v.placa">{{ v.tipo }} · {{ v.capacidadeToneladas }} t</option>
          </datalist>
        </label>
        <label class="tp-campo">
          Motorista
          <select v-model="nova.motoristaId">
            <option :value="null">Escolher depois</option>
            <option v-for="m in dados.motoristas" :key="m.id" :value="m.id">{{ m.nome }}{{ m.dados.cnhCategoria ? ` · CNH ${m.dados.cnhCategoria}` : '' }}</option>
          </select>
        </label>
        <label class="tp-campo">Toneladas <input v-model.number="nova.toneladas" type="number" min="0.5" step="0.5" :max="p?.falta" required /></label>
        <label class="tp-campo">Data da viagem <input v-model="nova.data" type="date" /></label>
        <p v-if="!dados.frota.length" class="tp-nota largo">Dica: cadastre a frota em Transportes para escolher a placa da lista.</p>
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
/* anel de progresso em CSS puro (conic-gradient) */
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
.grande {
  margin: 0;
  font-size: 44px;
  font-weight: 700;
  line-height: 1;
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
</style>
