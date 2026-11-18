<script setup lang="ts">
// Rota do motorista: o mapa com a linha saindo de onde o caminhão está agora até o destino.
// O trecho já rodado some (a linha encurta conforme ele anda). Ao lado: próximo destino, fila e horários.
import { AmbientLight, DirectionalLight, LightingEffect } from '@deck.gl/core'
import { PathLayer } from '@deck.gl/layers'
import type { MapboxOverlay } from '@deck.gl/mapbox'
import * as maplibregl from 'maplibre-gl'
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, ref, watch, watchEffect } from 'vue'
import { RouterLink } from 'vue-router'
import { api, type Caminhao, type LngLat, type StatusCaminhao } from '../../api'
import { camadasDosCaminhoes } from '../../caminhao3d'
import MapaBase from '../../components/MapaBase.vue'
import { usarMovimento } from '../../movimento'
import { chaveIds, hora, minutos } from '../../status'
import { useOperacao } from '../../stores/operacao'
import PaginaTransp from '../transportadora/PaginaTransp.vue'
import SeloStatus from '../transportadora/SeloStatus.vue'
import { useAtualizar } from '../transportadora/atualizar'
import type { Fila } from './MinhaViagemView.vue'

type Resposta = {
  agora: string
  viagem: {
    id: number
    placa: string
    status: StatusCaminhao
    origem: string
    terminal: { nome: string }
    janelaInicio: string | null
    janelaFim: string | null
    saidaSugerida: string | null
    saidaReal: string | null
    chegadaPrevista: string | null
    distanciaKm: number | null
    tempoComTransitoMin: number | null
    atrasoTransitoMin: number | null
    fila: Fila | null
  } | null
}
const { dados, erro, carregando } = useAtualizar(() => api.get<Resposta | null>('/motorista/viagem'), null)
const v = computed(() => dados.value?.viagem ?? null)

const op = useOperacao()
const { estado } = storeToRefs(op)
const cam = computed(() => (v.value ? (estado.value?.caminhoes.find((c) => c.id === v.value!.id) ?? null) : null))
const terminal = computed(() => estado.value?.terminais.find((t) => t.id === cam.value?.terminalId) ?? null)
const triagem = computed(() => estado.value?.triagens.find((t) => t.id === (cam.value?.triagemId ?? terminal.value?.triagemId)) ?? null)
const ida = computed<LngLat[]>(() => (cam.value?.rota && estado.value ? estado.value.linhas[cam.value.rota.linha] : []))
const fim = computed<LngLat[]>(() => terminal.value?.caminhoTriagem ?? [])

const zoom = ref(8.5)
const movimento = usarMovimento(estado, zoom)
const JA_NA_TRIAGEM: StatusCaminhao[] = ['no_patio', 'em_triagem', 'triado', 'chamado', 'descarregando']
const dist2 = (a: LngLat, b: LngLat) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2

/** O que falta andar: da posição atual, pelo resto da estrada, até o terminal. */
const restante = computed<LngLat[]>(() => {
  const c = cam.value
  if (!c || c.status === 'concluido' || c.status === 'retornando') return []
  const aqui = movimento.onde(c).pos
  void movimento.quadro.value // recalcula enquanto o caminhão anda
  if (JA_NA_TRIAGEM.includes(c.status)) {
    if (!fim.value.length) return []
    let i = 0
    fim.value.forEach((p, j) => dist2(p, aqui) < dist2(fim.value[i], aqui) && (i = j))
    return [aqui, ...fim.value.slice(i + 1)]
  }
  if (!ida.value.length) return []
  // ponto da estrada mais perto de onde o caminhão está, olhando só para frente do progresso
  const ini = Math.max(0, Math.floor(c.progresso * (ida.value.length - 1)) - 20)
  let i = ini
  for (let j = ini; j < ida.value.length; j++) if (dist2(ida.value[j], aqui) < dist2(ida.value[i], aqui)) i = j
  return [aqui, ...ida.value.slice(i + 1), ...fim.value]
})
/** Km que faltam, pela soma dos trechos da linha restante. */
const kmFaltam = computed(() => {
  const r = restante.value
  let km = 0
  for (let i = 1; i < r.length; i++) {
    const [a, b] = [r[i - 1], r[i]]
    const dx = (b[0] - a[0]) * 111.32 * Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180))
    const dy = (b[1] - a[1]) * 110.57
    km += Math.hypot(dx, dy)
  }
  return km
})

const LUZES = new LightingEffect({
  ambiente: new AmbientLight({ color: [255, 255, 255], intensity: 1.6 }),
  sol: new DirectionalLight({ color: [255, 250, 240], intensity: 2.4, direction: [1, 1, -2] }),
})
let mapa: maplibregl.Map | null = null
let overlay: MapboxOverlay | null = null
const pronto = ref(false)
watchEffect(() => {
  if (!pronto.value || !overlay) return
  const c = cam.value
  const camadas = []
  if (restante.value.length > 1)
    camadas.push(
      new PathLayer<LngLat[]>({ id: 'rota-restante', data: [restante.value], getPath: (d) => d, getColor: [0, 0, 0, 230], getWidth: 6, widthUnits: 'pixels', capRounded: true, jointRounded: true }),
    )
  if (c)
    camadas.push(
      ...camadasDosCaminhoes({
        prefixo: 'motorista',
        cams: [c],
        geracao: chaveIds([c.id]),
        quadro: movimento.quadro.value,
        zoom: zoom.value,
        onde: movimento.onde,
        escala: movimento.escala,
        rumo: (x: Caminhao) => movimento.onde(x).rumo ?? x.heading,
        corDaTransportadora: () => '#000000',
        selecionado: c.id,
      }),
    )
  overlay.setProps({ layers: camadas })
})

let marcadores: maplibregl.Marker[] = []
function ponto(lngLat: LngLat, texto: string, classe: string) {
  const el = document.createElement('div')
  el.className = `mk ${classe}`
  el.innerHTML = '<span class="mk-ponto"></span><span class="mk-texto"></span>'
  el.querySelector('.mk-texto')!.textContent = texto
  return new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -8] }).setLngLat(lngLat).addTo(mapa!)
}
let enquadrou = false
watch(
  () => [pronto.value, cam.value?.id, triagem.value?.id, terminal.value?.id],
  () => {
    if (!mapa || !cam.value) return
    marcadores.forEach((m) => m.remove())
    marcadores = []
    if (triagem.value) marcadores.push(ponto([triagem.value.lng, triagem.value.lat], triagem.value.nome, 'mk-patio'))
    if (terminal.value) marcadores.push(ponto([terminal.value.lng, terminal.value.lat], `Destino · ${terminal.value.nome}`, 'mk-terminal'))
    const pts = restante.value.length ? restante.value : [...ida.value, ...fim.value]
    if (!enquadrou && pts.length) {
      enquadrou = true
      const lngs = pts.map((p) => p[0])
      const lats = pts.map((p) => p[1])
      mapa.fitBounds(
        [
          [Math.min(...lngs), Math.min(...lats)],
          [Math.max(...lngs), Math.max(...lats)],
        ],
        { padding: 70, pitch: 40, duration: 0 },
      )
    }
  },
)
function aoFicarPronto(m: maplibregl.Map, o: MapboxOverlay) {
  mapa = m
  overlay = o
  overlay.setProps({ effects: [LUZES] })
  m.on('zoom', () => (zoom.value = m.getZoom()))
  zoom.value = m.getZoom()
  pronto.value = true
}
const seguir = () => cam.value && mapa?.flyTo({ center: movimento.onde(cam.value).pos, zoom: Math.max(zoom.value, 12), duration: 1000 })
onBeforeUnmount(() => marcadores.forEach((m) => m.remove()))

const proximo = computed(() => (cam.value && JA_NA_TRIAGEM.includes(cam.value.status) ? terminal.value?.nome : triagem.value?.nome) ?? 'pátio de triagem')
</script>

<template>
  <PaginaTransp v-if="!v" titulo="Rota">
    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
    <p v-else-if="carregando" class="tp-nota">Carregando…</p>
    <div v-else class="tp-vazio">
      <p>Nenhuma viagem para hoje, então não há rota para mostrar.</p>
      <RouterLink to="/motorista/viagens" class="tp-botao">Ver minhas viagens</RouterLink>
    </div>
  </PaginaTransp>

  <div v-else class="rota sem-barra">
    <aside class="lado sem-barra" aria-label="Informações da rota">
      <header>
        <p class="rotulo">Próximo destino</p>
        <h1>{{ proximo }}</h1>
        <SeloStatus :status="v.status" />
      </header>

      <section class="hero">
        <div class="par">
          <div>
            <p class="r">Faltam</p>
            <p class="grande tp-num">{{ restante.length > 1 ? `${Math.round(kmFaltam)} km` : '—' }}</p>
          </div>
          <div>
            <p class="r">{{ v.saidaReal ? 'Chegada prevista' : 'Saia às' }}</p>
            <p class="grande tp-num">{{ hora(v.saidaReal ? v.chegadaPrevista : v.saidaSugerida) }}</p>
          </div>
        </div>
        <p class="r">A linha preta é o que falta: ela encurta conforme você anda.</p>
      </section>

      <section v-if="v.fila" class="fila">
        <span class="num tp-num">{{ v.fila.naTriagem ?? v.fila.posicao }}º</span>
        <span>{{ v.fila.naTriagem ? `na fila da triagem, de ${v.fila.esperandoNaTriagem}` : `na fila do terminal, de ${v.fila.total} caminhões` }}</span>
      </section>

      <dl class="tp-dados">
        <div><dt>Caminhão</dt><dd class="tp-mono">{{ v.placa }}</dd></div>
        <div><dt>Saiu de</dt><dd>{{ v.origem }}</dd></div>
        <div><dt>Triagem</dt><dd>{{ triagem?.nome ?? '—' }}</dd></div>
        <div><dt>Terminal</dt><dd>{{ v.terminal.nome }}</dd></div>
        <div><dt>Janela no terminal</dt><dd class="tp-num">{{ v.janelaInicio ? `${hora(v.janelaInicio)}–${hora(v.janelaFim)}` : '—' }}</dd></div>
        <div><dt>Rota toda</dt><dd class="tp-num">{{ v.distanciaKm ? `${Math.round(v.distanciaKm)} km` : '—' }}<template v-if="v.tempoComTransitoMin"> · {{ minutos(v.tempoComTransitoMin) }}</template></dd></div>
        <div v-if="v.atrasoTransitoMin"><dt>Atraso por trânsito</dt><dd class="tp-num">{{ minutos(v.atrasoTransitoMin) }}</dd></div>
      </dl>
      <RouterLink to="/motorista" class="tp-link">← Voltar para Hoje</RouterLink>
    </aside>

    <section class="mapa" aria-label="Mapa da rota">
      <MapaBase :centro="[-48.745, -26.272]" :zoom="8.5" @pronto="aoFicarPronto" />
      <button v-if="cam" type="button" class="tp-botao seguir" @click="seguir">Onde estou</button>
      <div v-if="!estado" class="carregando"><p class="tp-nota">Carregando o mapa…</p></div>
    </section>
  </div>
</template>

<style src="../transportadora/padrao.css"></style>
<style scoped>
.rota {
  display: flex;
  min-height: 0;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
  overflow-y: auto;
}
@media (min-width: 1024px) {
  .rota {
    flex-direction: row;
    gap: 20px;
    overflow: hidden;
  }
}
.lado {
  display: grid;
  align-content: start;
  gap: 16px;
  width: 100%;
  max-height: 100%;
  overflow-y: auto;
  font-size: 14px;
}
@media (min-width: 1024px) {
  .lado {
    width: 380px;
    flex-shrink: 0;
  }
}
header {
  display: grid;
  justify-items: start;
  gap: 6px;
}
header h1 {
  margin: 0;
  font-size: 28px;
  line-height: 1.15;
}
.rotulo {
  margin: 0;
  color: var(--color-tinta-2);
}
.hero {
  display: grid;
  gap: 10px;
  padding: 20px;
  border-radius: 16px;
  background: linear-gradient(180deg, #1f1f1f 0%, #000 100%);
  color: #fff;
}
.hero p {
  margin: 0;
}
.hero .r {
  color: #bdbdbd;
  font-size: 13px;
}
.par {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.grande {
  font-size: 34px;
  font-weight: 700;
  line-height: 1.05;
}
.fila {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border: 2px solid var(--color-tinta);
  border-radius: 14px;
}
.fila .num {
  font-size: 34px;
  font-weight: 800;
}
.tp-link {
  justify-self: start;
}
.mapa {
  position: relative;
  min-height: 60vh;
  flex: 1;
  overflow: hidden;
  border-radius: 12px;
}
@media (min-width: 1024px) {
  .mapa {
    min-height: 0;
  }
}
.seguir {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 5;
}
.carregando {
  position: absolute;
  inset: 0;
  z-index: 6;
  display: grid;
  place-items: center;
  background: rgb(255 255 255 / 0.8);
}
</style>
