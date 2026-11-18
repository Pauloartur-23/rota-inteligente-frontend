<script setup lang="ts">
// Triagem: as voltas dos pedidos que passam por este pátio hoje. O operador lê o QR do motorista (câmera ou leitor)
// ou digita o código; a viagem entra na triagem e, atendida, é liberada para o terminal.
import { computed, ref } from 'vue'
import { api } from '../../api'
import QrLeitor from '../../components/QrLeitor.vue'
import PaginaTransp from '../transportadora/PaginaTransp.vue'
import { useAtualizar } from '../transportadora/atualizar'
import { ETAPAS, type Passagem } from './passagem'


const { dados, erro, atualizar } = useAtualizar(() => api.get<{ triagem: string; lista: Passagem[] }>('/triagem/agendamentos'), null as { triagem: string; lista: Passagem[] } | null)
const hh = (d: string | null) => (d ? new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—')
const naTriagem = computed(() => (dados.value?.lista ?? []).filter((p) => p.status === 'na_triagem'))
const chegando = computed(() => (dados.value?.lista ?? []).filter((p) => p.status === 'agendado'))
const passaram = computed(() => (dados.value?.lista ?? []).filter((p) => !['agendado', 'na_triagem'].includes(p.status)))

const msg = ref('')
const falha = ref('')
const ocupado = ref(false)
async function ler(codigo: string) {
  falha.value = msg.value = ''
  ocupado.value = true
  try {
    const p = await api.post<Passagem>('/triagem/agendamentos/ler', { codigo })
    msg.value = `${p.placa} entrou na triagem: ${p.motorista ?? 'sem motorista'}, pedido ${p.pedido}, ${p.volta}ª volta.`
    await atualizar()
  } catch (e) {
    falha.value = (e as Error).message
  } finally {
    ocupado.value = false
  }
}
async function liberar(p: Passagem) {
  falha.value = msg.value = ''
  try {
    await api.post(`/triagem/agendamentos/${p.id}/liberar`, {})
    msg.value = `${p.placa} liberado para o terminal.`
    await atualizar()
  } catch (e) {
    falha.value = (e as Error).message
  }
}
</script>

<template>
  <PaginaTransp titulo="Pedidos na triagem" :sub="dados ? `${dados.triagem} · viagens dos pedidos de hoje` : 'Viagens dos pedidos de hoje'">
    <section class="tp-cartao leitor" aria-labelledby="t-ler">
      <h2 id="t-ler">Ler o código do motorista</h2>
      <p class="tp-nota">Aponte a câmera para o QR do celular do motorista ou digite os 6 caracteres do código.</p>
      <QrLeitor :ocupado="ocupado" @codigo="ler" />
      <p v-if="msg" role="status" class="tp-aviso">{{ msg }}</p>
      <p v-if="falha || erro" role="alert" class="tp-erro">{{ falha || erro }}</p>
    </section>

    <section class="tp-secao" aria-labelledby="t-agora">
      <h2 id="t-agora">Na triagem agora <small>{{ naTriagem.length }}</small></h2>
      <div v-if="!naTriagem.length" class="tp-vazio"><p>Ninguém em atendimento. Leia o código de quem chegar.</p></div>
      <ul v-else class="cartoes">
        <li v-for="p in naTriagem" :key="p.id" class="tp-cartao">
          <div class="cabeca"><strong class="tp-mono">{{ p.placa }}</strong><span class="tp-selo alerta">Na triagem desde {{ hh(p.entradaTriagemEm) }}</span></div>
          <p class="tp-nota">{{ p.motorista ?? 'Sem motorista' }} · pedido <span class="tp-mono">{{ p.pedido }}</span> · {{ p.volta }}ª volta · {{ p.toneladas }} t de {{ p.produto.toLowerCase() }}</p>
          <button type="button" class="tp-botao" @click="liberar(p)">Liberar para o terminal</button>
        </li>
      </ul>
    </section>

    <section class="tp-secao" aria-labelledby="t-chegando">
      <h2 id="t-chegando">Chegando hoje <small>{{ chegando.length }}</small></h2>
      <div v-if="!chegando.length" class="tp-vazio"><p>Nenhuma viagem a caminho para hoje.</p></div>
      <div v-else class="tp-tabela">
        <table>
          <thead><tr><th>Chegada</th><th>Placa</th><th>Motorista</th><th>Pedido</th><th>Carga</th></tr></thead>
          <tbody>
            <tr v-for="p in chegando" :key="p.id">
              <td class="tp-num">{{ hh(p.chegadaPrevista) }}</td>
              <td class="tp-mono">{{ p.placa }}</td>
              <td>{{ p.motorista ?? '—' }}</td>
              <td class="tp-mono">{{ p.pedido }}</td>
              <td class="tp-num">{{ p.toneladas }} t {{ p.produto.toLowerCase() }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section v-if="passaram.length" class="tp-secao" aria-labelledby="t-passaram">
      <h2 id="t-passaram">Já liberados <small>{{ passaram.length }}</small></h2>
      <ul class="tp-cartao tp-lista">
        <li v-for="p in passaram" :key="p.id">
          <span class="tp-mono">{{ p.placa }}</span> · {{ p.motorista ?? '—' }} · liberado às {{ hh(p.liberadoTriagemEm) }} · <strong>{{ ETAPAS[p.status] }}</strong>
        </li>
      </ul>
    </section>
  </PaginaTransp>
</template>

<style scoped>
.leitor {
  max-width: 640px;
}
.cartoes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.cabeca {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
</style>
