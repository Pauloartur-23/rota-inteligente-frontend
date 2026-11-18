<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { api } from '../../api'
import PaginaTransp from '../transportadora/PaginaTransp.vue'
import { useAtualizar } from '../transportadora/atualizar'
import type { CargaMotorista } from './ViagensMotoristaView.vue'

// Detalhes de uma próxima viagem (carga de um pedido). Rota e horários entram quando o pedido virar cota no porto.
const id = useRoute().params.id
const { dados: c, erro } = useAtualizar(() => api.get<CargaMotorista | null>(`/motorista/cargas/${id}`), null)
const data = computed(() => (c.value?.data ? new Date(c.value.data).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }) : 'A combinar'))
const etapas = ['Designado pelo operador', 'Janela no terminal marcada', 'Saída', 'Chegada ao pátio', 'Descarga']
</script>

<template>
  <PaginaTransp :titulo="c ? `${c.pedido.origem} → porto` : 'Viagem'">
    <template #sub><RouterLink to="/motorista/viagens" class="tp-link">← Minhas viagens</RouterLink></template>
    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>

    <template v-if="c">
      <section class="hero">
        <p class="rotulo">{{ data }}</p>
        <h2>{{ c.toneladas }} t de {{ c.pedido.produto.toLowerCase() }}</h2>
        <p>{{ c.pedido.tipoOperacao === 'exportacao' ? 'Exportação' : 'Importação' }} para {{ c.pedido.cliente }}<template v-if="c.pedido.navio"> · navio {{ c.pedido.navio }}</template></p>
      </section>

      <div class="tp-grade g2">
        <section class="tp-cartao" aria-labelledby="t-dados">
          <h2 id="t-dados">Dados da viagem</h2>
          <dl class="tp-dados">
            <div><dt>Caminhão</dt><dd class="tp-mono">{{ c.placa }}</dd></div>
            <div><dt>Pedido</dt><dd class="tp-mono">{{ c.pedido.codigo }}</dd></div>
            <div><dt>Cliente</dt><dd>{{ c.pedido.cliente }}</dd></div>
            <div><dt>Origem</dt><dd>{{ c.pedido.origem }}</dd></div>
            <div><dt>Carga</dt><dd class="tp-num">{{ c.toneladas }} t de {{ c.pedido.produto.toLowerCase() }}</dd></div>
            <div><dt>Prazo do pedido</dt><dd class="tp-num">{{ c.pedido.prazo ? new Date(c.pedido.prazo).toLocaleDateString('pt-BR') : '—' }}</dd></div>
          </dl>
        </section>
        <section class="tp-cartao" aria-labelledby="t-etapas">
          <h2 id="t-etapas">Etapas</h2>
          <ol class="linha-tempo">
            <li v-for="(e, i) in etapas" :key="e" :class="{ feito: i === 0 }">{{ e }}</li>
          </ol>
          <p class="tp-nota">O horário de saída, a janela no terminal e o código da guarita aparecem aqui quando o porto marcar a janela desta carga.</p>
        </section>
      </div>
    </template>
  </PaginaTransp>
</template>

<style scoped>
.hero {
  display: grid;
  gap: 6px;
  padding: 24px;
  border-radius: 16px;
  background: linear-gradient(180deg, #1f1f1f 0%, #000 100%);
  color: #fff;
}
.hero h2 {
  margin: 0;
  font-size: 30px;
  line-height: 1.15;
}
.hero p {
  margin: 0;
  color: #d6d6d6;
}
.hero .rotulo {
  color: #a8a8a8;
  font-size: 13px;
  text-transform: capitalize;
}
.linha-tempo {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.linha-tempo li {
  position: relative;
  padding-left: 22px;
  color: var(--color-tinta-3);
}
.linha-tempo li::before {
  content: '';
  position: absolute;
  top: 5px;
  left: 0;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1.5px var(--color-tinta-3);
}
.linha-tempo li.feito {
  color: var(--color-tinta);
}
.linha-tempo li.feito::before {
  background: var(--color-tinta);
  box-shadow: none;
}
</style>
