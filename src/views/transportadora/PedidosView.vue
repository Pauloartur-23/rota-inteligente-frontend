<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { api, type Pedido } from '../../api'
import GraficoColunas from './GraficoColunas.vue'
import GraficoRosca from './GraficoRosca.vue'
import Janela from './Janela.vue'
import PaginaTransp from './PaginaTransp.vue'
import { useAtualizar } from './atualizar'

// Pedidos de transporte dos clientes: o operador abre pelo código e divide a carga em caminhões.
const { dados: pedidos, erro, carregando } = useAtualizar(() => api.get<Pedido[]>('/transportadora/pedidos'), [] as Pedido[])
const router = useRouter()
const ESTADO: Record<Pedido['status'], { rotulo: string; classe: string }> = {
  aberto: { rotulo: 'Para dividir', classe: 'origem' },
  em_planejamento: { rotulo: 'Dividindo', classe: 'estrada' },
  planejado: { rotulo: 'Carga toda dividida', classe: 'concluido' },
}
const filtro = ref<'' | Pedido['status']>('')
const lista = computed(() => pedidos.value.filter((p) => !filtro.value || p.status === filtro.value))
const conta = (s: Pedido['status']) => pedidos.value.filter((p) => p.status === s).length
const pct = (p: Pedido) => Math.min(100, Math.round((p.dividido / p.toneladas) * 100))

// Resumo no jeito do Início: números, rosca da situação e toneladas por cliente
const soma = (f: (p: Pedido) => number) => pedidos.value.reduce((t, p) => t + f(p), 0)
const metricas = computed(() => [
  { rotulo: 'Pedidos', valor: pedidos.value.length, destaque: true },
  { rotulo: 'Toneladas pedidas', valor: soma((p) => p.toneladas).toLocaleString('pt-BR') },
  { rotulo: 'Já em caminhões', valor: soma((p) => p.dividido).toLocaleString('pt-BR') },
  { rotulo: 'Caminhões escalados', valor: soma((p) => p.caminhoes ?? 0) },
])
const situacao = computed(() => (Object.keys(ESTADO) as Pedido['status'][]).map((s) => ({ rotulo: ESTADO[s].rotulo, valor: conta(s) })))
const porCliente = computed(() => {
  const m = new Map<string, number>()
  for (const p of pedidos.value) m.set(p.cliente, (m.get(p.cliente) ?? 0) + p.dividido)
  return [...m].map(([rotulo, valor]) => ({ rotulo, valor: Math.round(valor) }))
})

const abrindo = ref(false)
const codigo = ref('')
const falha = ref('')
const ocupado = ref(false)
async function abrir() {
  falha.value = ''
  ocupado.value = true
  try {
    const { id } = await api.post<{ id: number }>('/transportadora/pedidos/abrir', { codigo: codigo.value })
    abrindo.value = false
    router.push(`/transportadora/pedidos/${id}`)
  } catch (e) {
    falha.value = (e as Error).message
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <PaginaTransp titulo="Pedidos" sub="Pedidos dos clientes que esta transportadora vai levar">
    <template #acoes>
      <button type="button" class="tp-botao" @click="abrindo = true">Abrir pedido pelo código</button>
    </template>
    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>

    <dl v-if="pedidos.length" class="tp-grade metricas" aria-label="Resumo dos pedidos">
      <div v-for="m in metricas" :key="m.rotulo" class="tp-metrica" :class="{ destaque: m.destaque }"><dt>{{ m.rotulo }}</dt><dd>{{ m.valor }}</dd></div>
    </dl>
    <div v-if="pedidos.length" class="tp-grade g2">
      <figure class="tp-cartao">
        <figcaption><h3>Situação dos pedidos</h3></figcaption>
        <GraficoRosca :partes="situacao" centro="pedidos" />
      </figure>
      <figure class="tp-cartao">
        <figcaption><h3>Toneladas em caminhões por cliente</h3></figcaption>
        <GraficoColunas :colunas="porCliente" />
      </figure>
    </div>

    <div class="tp-chips" role="group" aria-label="Filtrar pedidos">
      <button type="button" class="tp-chip" :aria-pressed="!filtro" @click="filtro = ''">Todos <span class="n">{{ pedidos.length }}</span></button>
      <button v-for="(e, s) in ESTADO" :key="s" type="button" class="tp-chip" :aria-pressed="filtro === s" @click="filtro = filtro === s ? '' : s">
        {{ e.rotulo }} <span class="n">{{ conta(s) }}</span>
      </button>
    </div>

    <p v-if="carregando" class="tp-nota">Carregando…</p>
    <div v-else-if="!lista.length" class="tp-vazio">
      <p><strong>{{ pedidos.length ? 'Nenhum pedido neste filtro.' : 'Nenhum pedido aberto ainda.' }}</strong></p>
      <p>O cliente passa o código do pedido. Abra com ele para dividir a carga em caminhões e motoristas.</p>
      <button type="button" class="tp-botao" @click="abrindo = true">Abrir pedido pelo código</button>
    </div>
    <ul v-else class="cartoes">
      <li v-for="p in lista" :key="p.id">
        <RouterLink :to="`/transportadora/pedidos/${p.id}`" class="cartao">
          <div class="cabeca">
            <span class="tp-mono codigo">{{ p.codigo }}</span>
            <span class="tp-selo" :class="ESTADO[p.status].classe">{{ ESTADO[p.status].rotulo }}</span>
          </div>
          <h2>{{ p.produto }} · {{ p.toneladas.toLocaleString('pt-BR') }} t</h2>
          <p class="tp-nota">{{ p.tipoOperacao === 'exportacao' ? 'Exportação' : 'Importação' }} · {{ p.cliente }} · {{ p.origem }}<template v-if="p.navio"> · {{ p.navio }}</template></p>
          <div class="progresso">
            <span class="tp-trilho" aria-hidden="true"><div :style="{ width: `${pct(p)}%` }" /></span>
            <span class="tp-num">{{ pct(p) }}%</span>
          </div>
          <p class="tp-nota">Operador: <strong>{{ p.operador?.nome ?? 'nenhum' }}</strong></p>
          <p class="tp-nota">{{ p.caminhoes }} caminhões · {{ p.viagens ?? p.caminhoes }} viagens · faltam {{ p.falta.toLocaleString('pt-BR') }} t<template v-if="p.prazo"> · prazo {{ new Date(p.prazo).toLocaleDateString('pt-BR') }}</template></p>
        </RouterLink>
      </li>
    </ul>

    <Janela v-model="abrindo" titulo="Abrir pedido" sub="Digite o código que o cliente passou. O pedido passa a ser desta transportadora.">
      <form class="tp-form coluna" @submit.prevent="abrir">
        <label class="tp-campo">Código do pedido <input v-model="codigo" required maxlength="30" autocapitalize="characters" placeholder="Ex.: PED-4K7M2" class="tp-mono" /></label>
        <p v-if="falha" role="alert" class="tp-erro">{{ falha }}</p>
        <div><button class="tp-botao" :disabled="ocupado">{{ ocupado ? 'Abrindo…' : 'Abrir pedido' }}</button></div>
      </form>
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
.cartao {
  display: grid;
  gap: 10px;
  height: 100%;
  padding: 20px;
  border: 1px solid var(--color-borda);
  border-radius: 16px;
  background: var(--color-fundo);
  color: inherit;
  text-decoration: none;
  transition: box-shadow 0.2s ease, transform 0.2s ease, border-color 0.2s ease;
}
.cartao:hover,
.cartao:focus-visible {
  border-color: var(--color-tinta);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.08);
  transform: translateY(-2px);
}
.cabeca {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.codigo {
  font-weight: 700;
}
h2 {
  margin: 0;
  font-size: 20px;
}
.cartao .tp-nota {
  margin: 0;
}
.progresso {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 10px;
  font-weight: 500;
}
</style>
