<script setup lang="ts">
import Icone from '../../components/Icone.vue'
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { api, type Pedido, type Viagem, type Viagens } from '../../api'
import { hora } from '../../status'
import PaginaTransp from './PaginaTransp.vue'
import SeloStatus from './SeloStatus.vue'
import { useAtualizar } from './atualizar'

// Um cliente: o que já foi entregue hoje, os pedidos dele com a transportadora e as viagens do dia.
const id = Number(useRoute().params.id)
const { dados, erro, carregando } = useAtualizar(
  async () => {
    const [v, pedidos] = await Promise.all([api.get<Viagens>('/transportadora/viagens'), api.get<Pedido[]>('/transportadora/pedidos')])
    return { viagens: v.viagens.filter((x) => x.clienteId === id), pedidos }
  },
  { viagens: [] as Viagem[], pedidos: [] as Pedido[] },
)
const vs = computed(() => dados.value.viagens)
const c = computed(() => vs.value[0] ?? null)
const pedidos = computed(() => (c.value ? dados.value.pedidos.filter((p) => p.cliente === c.value!.cliente) : []))
const TIPO: Record<string, string> = { exportador: 'Exportador', importador: 'Importador', cooperativa: 'Cooperativa' }
const tons = (xs: Viagem[]) => xs.reduce((s, x) => s + x.toneladas, 0)
const concluidas = computed(() => vs.value.filter((x) => x.status === 'concluido'))
const total = computed(() => tons(vs.value))
const entregue = computed(() => tons(concluidas.value))
const pct = computed(() => (total.value ? Math.round((entregue.value / total.value) * 100) : 0))
const chegaram = computed(() => vs.value.filter((x) => x.chegadaPatio))
const pontuais = computed(() => chegaram.value.filter((x) => x.janelaFim && x.chegadaPatio! <= x.janelaFim).length)
const navios = computed(() => [...new Set(vs.value.map((x) => x.navio && `${x.navio.nome} · ${x.navio.tipoOperacao === 'exportacao' ? 'exportação' : 'importação'} de ${x.navio.produto.toLowerCase()}`).filter(Boolean))])
const ESTADO: Record<Pedido['status'], { rotulo: string; classe: string }> = {
  aberto: { rotulo: 'Para dividir', classe: 'origem' },
  em_planejamento: { rotulo: 'Dividindo', classe: 'estrada' },
  planejado: { rotulo: 'Carga toda dividida', classe: 'concluido' },
}
const pctPedido = (p: Pedido) => Math.min(100, Math.round((p.dividido / p.toneladas) * 100))
</script>

<template>
  <PaginaTransp :titulo="c?.cliente ?? 'Cliente'">
    <template #sub><RouterLink to="/transportadora/clientes" class="tp-link"><Icone nome="arrow-small-left" class="align-middle" /> Todos os clientes</RouterLink></template>
    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
    <p v-else-if="carregando" class="tp-nota">Carregando…</p>
    <p v-else-if="!c" class="tp-vazio">Este cliente não tem viagens com a transportadora hoje.</p>

    <template v-if="c">
      <div class="tp-grade g3">
        <section class="tp-cartao" aria-labelledby="t-cli">
          <h2 id="t-cli">Cliente</h2>
          <dl class="tp-dados">
            <div><dt>Empresa</dt><dd>{{ c.cliente }}</dd></div>
            <div><dt>Tipo</dt><dd>{{ TIPO[c.clienteTipo] ?? c.clienteTipo }}</dd></div>
            <div><dt>Cidade</dt><dd>{{ c.clienteCidade }}</dd></div>
            <div><dt>Navios</dt><dd>{{ navios.join('; ') || '—' }}</dd></div>
          </dl>
        </section>

        <section class="tp-cartao entrega" aria-labelledby="t-ent">
          <h2 id="t-ent">Entregue hoje</h2>
          <div class="anel" :style="{ '--p': pct }" role="img" :aria-label="`${pct}% das toneladas de hoje entregues`">
            <span><strong class="tp-num">{{ pct }}%</strong><small>entregue</small></span>
          </div>
          <dl class="tp-dados">
            <div><dt>Toneladas</dt><dd class="tp-num">{{ entregue.toLocaleString('pt-BR') }} de {{ total.toLocaleString('pt-BR') }} t</dd></div>
          </dl>
        </section>

        <section class="tp-cartao" aria-labelledby="t-num">
          <h2 id="t-num">Viagens de hoje</h2>
          <dl class="numeros">
            <div><dt>Viagens</dt><dd>{{ vs.length }}</dd></div>
            <div><dt>Concluídas</dt><dd>{{ concluidas.length }}</dd></div>
            <div><dt>No horário</dt><dd>{{ chegaram.length ? `${pontuais}/${chegaram.length}` : '—' }}</dd></div>
            <div><dt>Pedidos</dt><dd>{{ pedidos.length }}</dd></div>
          </dl>
        </section>
      </div>

      <section class="tp-secao" aria-labelledby="t-ped">
        <h2 id="t-ped">Pedidos deste cliente <small>{{ pedidos.length }}</small></h2>
        <div v-if="!pedidos.length" class="tp-vazio">
          <p>Nenhum pedido deste cliente aberto pela transportadora.</p>
          <RouterLink to="/transportadora/pedidos" class="tp-botao">Ir para Pedidos</RouterLink>
        </div>
        <ul v-else class="cartoes">
          <li v-for="p in pedidos" :key="p.id">
            <RouterLink :to="`/transportadora/pedidos/${p.id}`" class="cartao">
              <div class="cabeca">
                <span class="tp-mono codigo">{{ p.codigo }}</span>
                <span class="tp-selo" :class="ESTADO[p.status].classe">{{ ESTADO[p.status].rotulo }}</span>
              </div>
              <strong>{{ p.produto }} · {{ p.toneladas.toLocaleString('pt-BR') }} t</strong>
              <div class="progresso">
                <span class="tp-trilho" aria-hidden="true"><div :style="{ width: `${pctPedido(p)}%` }" /></span>
                <span class="tp-num">{{ pctPedido(p) }}%</span>
              </div>
            </RouterLink>
          </li>
        </ul>
      </section>

      <section class="tp-secao" aria-labelledby="t-via">
        <h2 id="t-via">Viagens de hoje <small>{{ vs.length }}</small></h2>
        <div class="tp-tabela">
          <table>
            <thead><tr><th>Placa</th><th>Status</th><th>Motorista</th><th>Navio</th><th>Saída</th><th>Janela</th><th>Ton.</th></tr></thead>
            <tbody>
              <tr v-for="v in vs" :key="v.id">
                <td class="tp-mono">{{ v.placa }}</td>
                <td><SeloStatus :status="v.status" /></td>
                <td :class="{ 'tp-fraco': !v.motoristaId }">{{ v.motoristaId ? v.motorista : 'Sem motorista' }}</td>
                <td>{{ v.navio?.nome ?? '—' }}</td>
                <td class="tp-num">{{ hora(v.saidaSugerida) }}</td>
                <td class="tp-num">{{ v.janelaInicio ? `${hora(v.janelaInicio)}–${hora(v.janelaFim)}` : '—' }}</td>
                <td class="tp-num">{{ v.toneladas }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </PaginaTransp>
</template>

<style scoped>
.entrega {
  justify-items: center;
}
.entrega h2,
.entrega .tp-dados {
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
.numeros {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
}
.numeros > div {
  padding: 12px;
  border-radius: 12px;
  background: var(--color-fundo-2);
}
.numeros dt {
  color: var(--color-tinta-2);
  font-size: 12px;
}
.numeros dd {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.cartoes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.cartao {
  display: grid;
  gap: 10px;
  padding: 18px;
  border: 1px solid var(--color-borda);
  border-radius: 16px;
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
.progresso {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 10px;
}
</style>
