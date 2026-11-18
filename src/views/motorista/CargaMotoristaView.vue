<script setup lang="ts">
import * as maplibregl from 'maplibre-gl'
import QRCode from 'qrcode'
import { computed, ref, watch } from 'vue'
import Icone from '../../components/Icone.vue'
import { RouterLink, useRoute } from 'vue-router'
import { api } from '../../api'
import MapaBase from '../../components/MapaBase.vue'
import PaginaTransp from '../transportadora/PaginaTransp.vue'
import { useAtualizar } from '../transportadora/atualizar'
import type { CargaMotorista } from './ViagensMotoristaView.vue'

// Uma viagem do pedido para o motorista: cada volta já calculada (rota, saída, janela no terminal, lugar na fila
// e código da guarita), com a rota desenhada no mapa.
const id = useRoute().params.id
const { dados: c, erro } = useAtualizar(() => api.get<CargaMotorista | null>(`/motorista/cargas/${id}`), null)
const volta = ref(0)
const a = computed(() => c.value?.agenda[volta.value] ?? null)
const dia = (d: string) => new Date(d).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
const hh = (d: string) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const horas = (min: number) => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')}`
const PROVEDOR: Record<string, string> = { tomtom: 'com o trânsito previsto (TomTom)', osrm: 'sem trânsito (OSRM)', demo: 'rota de demonstração' }

// etapas reais da volta escolhida: a triagem e o terminal marcam quando leem o código
const hora = (d: string | null | undefined) => (d ? ` · ${new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : '')
const etapas = computed(() => [
  { t: 'Designado pelo operador', feito: true },
  { t: 'Rota, janela e fila calculadas', feito: !!c.value?.agenda.length },
  { t: `Entrou na triagem (código lido)${hora(a.value?.entradaTriagemEm)}`, feito: !!a.value?.entradaTriagemEm },
  { t: `Liberado pela triagem${hora(a.value?.liberadoTriagemEm)}`, feito: !!a.value?.liberadoTriagemEm },
  { t: `Chegou ao terminal (código lido)${hora(a.value?.chegadaTerminalEm)}`, feito: !!a.value?.chegadaTerminalEm },
  { t: `Descarga concluída${hora(a.value?.concluidoEm)}`, feito: !!a.value?.concluidoEm },
])

// QR do código da guarita da volta escolhida
const qr = ref('')
watch(
  () => a.value?.codigoAcesso,
  async (codigo) => {
    qr.value = codigo ? await QRCode.toDataURL(codigo, { margin: 1, width: 240, color: { dark: '#000000', light: '#ffffff' } }) : ''
  },
  { immediate: true },
)

// Mapa: a linha da rota é uma camada do próprio mapa (fica exatamente em cima da rua)
let mapa: maplibregl.Map | null = null
const pronto = ref(false)
function aoFicarPronto(m: maplibregl.Map) {
  mapa = m
  pronto.value = true
}
watch([pronto, () => a.value?.id], () => {
  const pts = a.value?.rota
  if (!mapa || !pts?.length) return
  const linha = pts.map(([lat, lng]) => [lng, lat] as [number, number])
  const dados = { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: linha } }
  const fonte = mapa.getSource('rota') as maplibregl.GeoJSONSource | undefined
  if (fonte) fonte.setData(dados)
  else {
    mapa.addSource('rota', { type: 'geojson', data: dados })
    mapa.addLayer({ id: 'rota-borda', type: 'line', source: 'rota', paint: { 'line-color': '#ffffff', 'line-width': 9 }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
    mapa.addLayer({ id: 'rota', type: 'line', source: 'rota', paint: { 'line-color': '#000000', 'line-width': 5 }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
  }
  const b = linha.reduce((bb, p) => bb.extend(p), new maplibregl.LngLatBounds(linha[0], linha[0]))
  mapa.fitBounds(b, { padding: 40, pitch: 0, bearing: 0, duration: 600 })
})
</script>

<template>
  <PaginaTransp :titulo="c ? `${c.pedido.origem} → porto` : 'Viagem'">
    <template #sub><RouterLink to="/motorista/viagens" class="tp-link"><Icone nome="arrow-small-left" class="align-middle" /> Minhas viagens</RouterLink></template>
    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>

    <template v-if="c">
      <section class="hero">
        <p class="rotulo">{{ a ? dia(a.saidaSugerida) : 'Dia a combinar' }}</p>
        <h2 v-if="a">Saia às <span class="tp-num">{{ hh(a.saidaSugerida) }}</span></h2>
        <h2 v-else>Rota ainda não calculada</h2>
        <p>
          {{ c.toneladas }} t de {{ c.pedido.produto.toLowerCase() }}{{ c.voltas > 1 ? ` · ${c.voltas} voltas` : '' }} · {{ c.pedido.tipoOperacao === 'exportacao' ? 'exportação' : 'importação' }} para
          {{ c.pedido.cliente }}
        </p>
      </section>

      <div v-if="c.agenda.length > 1" class="tp-chips" role="tablist" aria-label="Voltas">
        <button v-for="(x, k) in c.agenda" :key="x.id" type="button" role="tab" class="tp-chip" :aria-selected="volta === k" :aria-pressed="volta === k" @click="volta = k">
          {{ x.volta }}ª volta · {{ hh(x.saidaSugerida) }}
        </button>
      </div>

      <p v-if="!c.agenda.length" class="tp-vazio">
        A rota, a janela no terminal e o lugar na fila aparecem aqui quando o operador puser a placa do caminhão e o seu nome nesta viagem.
      </p>

      <template v-if="a">
        <div class="tp-grade g3">
          <section class="tp-cartao" aria-labelledby="t-horario">
            <h2 id="t-horario">Horários da {{ a.volta }}ª volta</h2>
            <dl class="tp-dados">
              <div><dt>Saída</dt><dd class="tp-num"><strong>{{ hh(a.saidaSugerida) }}</strong></dd></div>
              <div><dt>Chegada ao pátio</dt><dd class="tp-num">{{ hh(a.chegadaPrevista) }}</dd></div>
              <div><dt>Janela no terminal</dt><dd class="tp-num">{{ hh(a.janelaInicio) }}–{{ hh(a.janelaFim) }}</dd></div>
              <div><dt>Distância</dt><dd class="tp-num">{{ Math.round(a.distanciaKm) }} km · {{ horas(a.tempoMin) }}</dd></div>
            </dl>
            <p class="tp-nota">Tempo calculado {{ PROVEDOR[a.provedor] ?? a.provedor }}, já com 15 min de folga na saída.</p>
          </section>

          <section class="tp-cartao fila" aria-labelledby="t-fila">
            <h2 id="t-fila">Lugar na fila</h2>
            <p class="grande tp-num">{{ a.fila.posicao }}º</p>
            <p class="tp-nota">
              de {{ a.fila.total }} caminhões que chegam ao {{ c.pedido.terminal ?? 'terminal' }} em {{ new Date(a.chegadaPrevista).toLocaleDateString('pt-BR') }}. Sua chegada está marcada para as
              <strong>{{ hh(a.chegadaPrevista) }}</strong>.
            </p>
          </section>

          <section class="tp-cartao guarita" aria-labelledby="t-guarita">
            <h2 id="t-guarita">Código da guarita</h2>
            <img v-if="qr" :src="qr" :alt="`QR code do código ${a.codigoAcesso}`" width="160" height="160" />
            <p class="codigo tp-mono">{{ a.codigoAcesso }}</p>
            <p class="tp-nota">Mostre na triagem e depois no terminal. Vale só para a {{ a.volta }}ª volta, caminhão {{ c.placa }}, no dia da viagem.</p>
          </section>
        </div>

        <section class="tp-secao" aria-labelledby="t-mapa">
          <h2 id="t-mapa">Rota: {{ c.pedido.origem }} → pátio de triagem → {{ c.pedido.terminal ?? 'terminal' }}</h2>
          <p v-if="c.pedido.tipoOperacao === 'importacao'" class="tp-nota">Importação: você chega pela triagem para buscar a carga no terminal e volta carregado pelo mesmo caminho (terminal → triagem → {{ c.pedido.origem }}).</p>
          <div class="mapa"><MapaBase :centro="[-48.9, -26.3]" :zoom="8" @pronto="aoFicarPronto" /></div>
        </section>
      </template>

      <div class="tp-grade g2">
        <section class="tp-cartao" aria-labelledby="t-dados">
          <h2 id="t-dados">Dados da viagem</h2>
          <dl class="tp-dados">
            <div><dt>Caminhão</dt><dd class="tp-mono">{{ c.placa || 'a definir' }}</dd></div>
            <div><dt>Terminal</dt><dd>{{ c.pedido.terminal ?? '—' }}</dd></div>
            <div><dt>Pedido</dt><dd class="tp-mono">{{ c.pedido.codigo }}</dd></div>
            <div><dt>Cliente</dt><dd>{{ c.pedido.cliente }}</dd></div>
            <div><dt>Origem</dt><dd>{{ c.pedido.origem }}</dd></div>
            <div><dt>Navio</dt><dd>{{ c.pedido.navio ?? '—' }}</dd></div>
            <div><dt>Prazo do pedido</dt><dd class="tp-num">{{ c.pedido.prazo ? new Date(c.pedido.prazo).toLocaleDateString('pt-BR') : '—' }}</dd></div>
          </dl>
        </section>
        <section class="tp-cartao" aria-labelledby="t-etapas">
          <h2 id="t-etapas">Etapas</h2>
          <ol class="linha-tempo">
            <li v-for="e in etapas" :key="e.t" :class="{ feito: e.feito }">{{ e.t }}</li>
          </ol>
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
  font-size: 34px;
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
.fila .grande {
  margin: 0;
  font-size: 44px;
  font-weight: 700;
  line-height: 1;
}
.guarita {
  justify-items: center;
  text-align: center;
}
.guarita h2 {
  justify-self: stretch;
  text-align: left;
}
.codigo {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  letter-spacing: 0.12em;
}
.mapa {
  height: 360px;
  overflow: hidden;
  border-radius: 16px;
}
</style>
