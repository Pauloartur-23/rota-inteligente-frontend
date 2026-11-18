<script setup lang="ts">
// Terminal: valida os pedidos que os clientes cadastraram. Liberar gera o PED-XXXXX e avisa o cliente por email;
// recusar pede um motivo, que também vai por email.
import { computed, ref } from 'vue'
import { api, type PedidoDoCliente } from '../../api'
import Janela from '../transportadora/Janela.vue'
import PaginaTransp from '../transportadora/PaginaTransp.vue'
import { useAtualizar } from '../transportadora/atualizar'

const { dados, erro, atualizar } = useAtualizar(() => api.get<PedidoDoCliente[]>('/terminal/pedidos-cliente'), [] as PedidoDoCliente[])
const STATUS = { aguardando: 'Aguardando', liberado: 'Liberado', recusado: 'Recusado' } as const
const aba = ref<PedidoDoCliente['status']>('aguardando')
const conta = computed(() => {
  const n = { aguardando: 0, liberado: 0, recusado: 0 }
  for (const p of dados.value) n[p.status]++
  return n
})
const lista = computed(() => dados.value.filter((p) => p.status === aba.value))
const dia = (d: string | null) => (d ? new Date(d).toLocaleDateString('pt-BR') : '—')

const msg = ref('')
const falha = ref('')
const ocupado = ref(0)
async function liberar(p: PedidoDoCliente) {
  if (!confirm(`Liberar o pedido ${p.codigoCliente} de ${p.cliente}? O cliente recebe o código PED por email.`)) return
  falha.value = msg.value = ''
  ocupado.value = p.id
  try {
    const r = await api.post<PedidoDoCliente>(`/terminal/pedidos-cliente/${p.id}/liberar`, {})
    msg.value = `Pedido ${p.codigoCliente} liberado com o código ${r.codigo}. O cliente foi avisado por email.`
    await atualizar()
  } catch (e) {
    falha.value = (e as Error).message
  } finally {
    ocupado.value = 0
  }
}
const recusando = ref<PedidoDoCliente | null>(null)
const motivo = ref('')
const abrirRecusa = computed({ get: () => !!recusando.value, set: (v) => !v && (recusando.value = null) })
async function recusar() {
  const p = recusando.value
  if (!p) return
  falha.value = msg.value = ''
  ocupado.value = p.id
  try {
    await api.post(`/terminal/pedidos-cliente/${p.id}/recusar`, { motivo: motivo.value })
    msg.value = `Pedido ${p.codigoCliente} recusado. O cliente recebeu o motivo por email.`
    recusando.value = null
    motivo.value = ''
    await atualizar()
  } catch (e) {
    falha.value = (e as Error).message
  } finally {
    ocupado.value = 0
  }
}
</script>

<template>
  <PaginaTransp titulo="Validar pedidos" sub="Pedidos que os clientes cadastraram para este terminal">
    <p v-if="msg" role="status" class="tp-aviso">{{ msg }}</p>
    <p v-if="erro || falha" role="alert" class="tp-erro">{{ erro || falha }}</p>

    <div class="tp-chips" role="group" aria-label="Situação">
      <button v-for="(r, s) in STATUS" :key="s" type="button" class="tp-chip" :aria-pressed="aba === s" @click="aba = s">
        {{ r }} <span class="n">{{ conta[s] }}</span>
      </button>
    </div>

    <div v-if="!lista.length" class="tp-vazio"><p>Nenhum pedido {{ STATUS[aba].toLowerCase() }}.</p></div>
    <div v-else class="tp-tabela">
      <table>
        <thead>
          <tr>
            <th>Código do cliente</th>
            <th>Cliente</th>
            <th>Operação</th>
            <th>Toneladas</th>
            <th>Navio</th>
            <th>Prazo</th>
            <th>{{ aba === 'liberado' ? 'PED' : aba === 'recusado' ? 'Motivo' : 'Enviado' }}</th>
            <th v-if="aba === 'aguardando'"><span class="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in lista" :key="p.id">
            <td class="tp-mono">{{ p.codigoCliente }}</td>
            <td>{{ p.cliente }}<br /><small class="tp-fraco">{{ p.origem }}</small></td>
            <td>{{ p.tipoOperacao === 'exportacao' ? 'Exportação' : 'Importação' }} de {{ p.produto.toLowerCase() }}</td>
            <td class="tp-num">{{ p.toneladas.toLocaleString('pt-BR') }} t</td>
            <td>{{ p.navio ?? '—' }}</td>
            <td class="tp-num">{{ dia(p.prazo) }}</td>
            <td v-if="aba === 'liberado'" class="tp-mono">{{ p.codigo }}<br /><small class="tp-fraco">{{ p.transportadora ?? 'sem transportadora ainda' }}</small></td>
            <td v-else-if="aba === 'recusado'">{{ p.motivoRecusa }}</td>
            <td v-else class="tp-num">{{ dia(p.criadoEm) }}</td>
            <td v-if="aba === 'aguardando'" class="acoes">
              <button type="button" class="tp-botao peq" :disabled="ocupado === p.id" @click="liberar(p)">Liberar</button>
              <button type="button" class="tp-botao-linha peq" :disabled="ocupado === p.id" @click="((recusando = p), (motivo = ''))">Recusar</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <Janela v-model="abrirRecusa" titulo="Recusar pedido" :sub="recusando ? `${recusando.codigoCliente} · ${recusando.cliente}` : ''">
      <form class="tp-form" @submit.prevent="recusar">
        <label class="tp-campo">Motivo (vai para o cliente) <input v-model="motivo" required maxlength="300" placeholder="Ex.: navio sem janela nesta semana" /></label>
        <div><button class="tp-botao" :disabled="!!ocupado">Recusar pedido</button></div>
      </form>
    </Janela>
  </PaginaTransp>
</template>

<style scoped>
.acoes {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  white-space: nowrap;
}
</style>
