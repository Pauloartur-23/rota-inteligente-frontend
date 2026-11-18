<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { api, type Viagem, type Viagens } from '../../api'
import { ETAPAS } from '../../status'
import PaginaTransp from './PaginaTransp.vue'
import SeloStatus from './SeloStatus.vue'
import { useAtualizar } from './atualizar'

// Transportes: só os caminhões da transportadora e os dados de cada um (placa, motorista, capacidade, tamanho).
const { dados, erro, carregando } = useAtualizar(() => api.get<Viagens>('/transportadora/viagens'), { agora: '', viagens: [] as Viagem[] })
const caminhoes = computed(() => dados.value.viagens)

const etapa = ref('')
const busca = ref('')
const etapaDe = (v: Viagem) => ETAPAS.find((e) => (e.status as readonly string[]).includes(v.status))?.id
const contagem = computed(() => Object.fromEntries(ETAPAS.map((e) => [e.id, caminhoes.value.filter((v) => etapaDe(v) === e.id).length])))
const lista = computed(() => {
  const q = busca.value.trim().toLowerCase()
  return caminhoes.value.filter((v) => (!etapa.value || etapaDe(v) === etapa.value) && (!q || [v.placa, v.motorista].some((s) => s.toLowerCase().includes(q))))
})
const metricas = computed(() => [
  { rotulo: 'Caminhões', valor: caminhoes.value.length, destaque: true },
  { rotulo: 'Capacidade total', valor: `${caminhoes.value.reduce((s, v) => s + v.capacidadeToneladas, 0).toLocaleString('pt-BR')} t` },
  { rotulo: 'Com motorista', valor: caminhoes.value.filter((v) => v.motoristaId).length },
  { rotulo: 'Em movimento', valor: caminhoes.value.filter((v) => etapaDe(v) === 'estrada' || etapaDe(v) === 'porto').length },
])
</script>

<template>
  <PaginaTransp titulo="Transportes" sub="Os caminhões da transportadora">
    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>

    <dl class="tp-grade metricas" aria-label="Resumo da frota">
      <div v-for="m in metricas" :key="m.rotulo" class="tp-metrica" :class="{ destaque: m.destaque }"><dt>{{ m.rotulo }}</dt><dd>{{ m.valor }}</dd></div>
    </dl>

    <div class="filtros">
      <div class="tp-chips" role="group" aria-label="Filtrar por etapa">
        <button type="button" class="tp-chip" :aria-pressed="!etapa" @click="etapa = ''">Todos <span class="n">{{ caminhoes.length }}</span></button>
        <button v-for="e in ETAPAS" :key="e.id" type="button" class="tp-chip" :aria-pressed="etapa === e.id" @click="etapa = etapa === e.id ? '' : e.id">
          {{ e.rotulo }} <span class="n">{{ contagem[e.id] }}</span>
        </button>
      </div>
      <label class="tp-campo busca">
        <span class="sr-only">Buscar caminhão</span>
        <input v-model="busca" type="search" placeholder="Placa ou motorista…" />
      </label>
    </div>

    <p v-if="carregando" class="tp-nota">Carregando…</p>
    <div v-else-if="!lista.length" class="tp-vazio"><p>Nenhum caminhão encontrado.</p></div>
    <ul v-else class="caminhoes">
      <li v-for="v in lista" :key="v.id">
        <RouterLink :to="`/transportadora/viagens/${v.id}`" class="caminhao" :aria-label="`Caminhão ${v.placa}`">
          <div class="placa-linha">
            <span class="placa">{{ v.placa }}</span>
            <SeloStatus :status="v.status" />
          </div>
          <p class="motorista" :class="{ 'tp-fraco': !v.motoristaId }">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM5 20a7 7 0 0 1 14 0" /></svg>
            {{ v.motoristaId ? v.motorista : 'Sem motorista' }}
          </p>
          <dl class="ficha">
            <div><dt>Capacidade</dt><dd>{{ v.capacidadeToneladas }} t</dd></div>
            <div><dt>Peso bruto</dt><dd>{{ (v.pesoKg / 1000).toLocaleString('pt-BR') }} t</dd></div>
            <div><dt>Comprimento</dt><dd>{{ v.comprimentoM.toLocaleString('pt-BR') }} m</dd></div>
            <div><dt>Viagens hoje</dt><dd>{{ v.carrossel ? 'Várias' : '1' }}</dd></div>
          </dl>
        </RouterLink>
      </li>
    </ul>
  </PaginaTransp>
</template>

<style scoped>
.filtros {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.busca {
  flex: 0 1 280px;
}
.caminhoes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.caminhao {
  display: grid;
  gap: 12px;
  height: 100%;
  padding: 18px;
  border: 1px solid var(--color-borda);
  border-radius: 16px;
  background: var(--color-fundo);
  color: inherit;
  text-decoration: none;
  transition: box-shadow 0.2s ease, transform 0.2s ease, border-color 0.2s ease;
}
.caminhao:hover,
.caminhao:focus-visible {
  border-color: var(--color-tinta);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.08);
  transform: translateY(-2px);
}
.placa-linha {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
/* placa no jeito da placa Mercosul: fundo branco, borda preta, faixa preta em cima */
.placa {
  padding: 6px 12px 4px;
  border: 2px solid var(--color-tinta);
  border-top-width: 7px;
  border-radius: 6px;
  font-family: var(--font-mono);
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.08em;
}
.motorista {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-weight: 500;
}
.motorista svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
}
.ficha {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin: 0;
  padding-top: 12px;
  border-top: 1px solid var(--color-borda);
}
.ficha dt {
  color: var(--color-tinta-2);
  font-size: 12px;
}
.ficha dd {
  margin: 0;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
</style>
