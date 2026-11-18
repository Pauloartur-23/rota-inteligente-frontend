<script setup lang="ts">
// Rota do motorista no jeito do Waze: o mapa segue o caminhão (centralizado e girando com ele) e a linha preta
// sai de onde ele está até o destino, encurtando conforme anda. Se o motorista mexe no mapa, aparece
// "Recentralizar". Botões marcam trânsito, acidente ou perigo no ponto em que ele está; os avisos de todos
// aparecem no mapa por 2 horas.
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
type AlertaVia = { id: number; tipo: 'transito' | 'acidente' | 'perigo'; lat: number; lng: number; criadoEm: string; meu: boolean }
const { dados, erro, carregando } = useAtualizar(() => api.get<Resposta | null>('/motorista/viagem'), null)
const { dados: alertas, atualizar: atualizarAlertas } = useAtualizar(() => api.get<AlertaVia[]>('/alertas-via'), [] as AlertaVia[])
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
const aqui = computed<LngLat | null>(() => {
  void movimento.quadro.value // anda junto com o caminhão
  return cam.value ? movimento.onde(cam.value).pos : null
})

/**
 * Resto da linha a partir de p: projeta p no trecho mais próximo e segue pelos vértices da própria estrada.
 * Começar no vértice mais próximo cortava a curva quando ele já estava à frente (a linha saía da rua).
 */
function daquiPraFrente(linha: LngLat[], p: LngLat, ini = 0): LngLat[] {
  if (linha.length < 2) return linha.slice()
  const k = Math.cos(p[1] * (Math.PI / 180)) // longitude encolhe com a latitude
  let melhor = { d: Infinity, q: linha[ini], prox: ini + 1 }
  for (let j = ini; j < linha.length - 1; j++) {
    const [a, b] = [linha[j], linha[j + 1]]
    const dx = (b[0] - a[0]) * k
    const dy = b[1] - a[1]
    const l2 = dx * dx + dy * dy
    const t = l2 ? Math.max(0, Math.min(1, (((p[0] - a[0]) * k) * dx + (p[1] - a[1]) * dy) / l2)) : 0
    const q: LngLat = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    const d = ((p[0] - q[0]) * k) ** 2 + (p[1] - q[1]) ** 2
    if (d < melhor.d) melhor = { d, q, prox: j + 1 }
  }
  return [melhor.q, ...linha.slice(melhor.prox)]
}

/** O que falta andar: da posição atual, pelo resto da estrada, até o terminal. */
const restante = computed<LngLat[]>(() => {
  const c = cam.value
  const p = aqui.value
  if (!c || !p || c.status === 'concluido' || c.status === 'retornando') return []
  if (JA_NA_TRIAGEM.includes(c.status)) return fim.value.length ? daquiPraFrente(fim.value, p) : []
  if (!ida.value.length) return []
  const ini = Math.max(0, Math.floor(c.progresso * (ida.value.length - 1)) - 20)
  return [...daquiPraFrente(ida.value, p, ini), ...fim.value]
})
const kmEntre = (a: LngLat, b: LngLat) => Math.hypot((b[0] - a[0]) * 111.32 * Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180)), (b[1] - a[1]) * 110.57)
const kmFaltam = computed(() => restante.value.reduce((s, p, i, r) => (i ? s + kmEntre(r[i - 1], p) : s), 0))

// ---------- Mapa ----------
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
      new PathLayer<LngLat[]>({ id: 'rota-borda', data: [restante.value], getPath: (d) => d, getColor: [255, 255, 255, 255], getWidth: 11, widthUnits: 'pixels', capRounded: true, jointRounded: true }),
      new PathLayer<LngLat[]>({ id: 'rota-restante', data: [restante.value], getPath: (d) => d, getColor: [0, 0, 0, 240], getWidth: 7, widthUnits: 'pixels', capRounded: true, jointRounded: true }),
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

// Câmera que segue o caminhão: centro na posição e o mapa gira para a frente dele ficar para cima
const seguindo = ref(true)
let rumoCamera: number | null = null
watch([aqui, pronto], () => {
  if (!seguindo.value || !mapa || !aqui.value || !cam.value) return
  const alvo = movimento.onde(cam.value).rumo ?? cam.value.heading
  // giro suave: anda 15% do caminho até o rumo novo, pelo lado mais curto
  rumoCamera = rumoCamera == null ? alvo : rumoCamera + ((((alvo - rumoCamera) % 360) + 540) % 360 - 180) * 0.15
  mapa.jumpTo({ center: aqui.value, bearing: rumoCamera })
})
function recentralizar() {
  if (!mapa || !aqui.value) return
  seguindo.value = true
  mapa.easeTo({ center: aqui.value, zoom: 14.5, pitch: 55, bearing: rumoCamera ?? 0, duration: 800 })
}
function verRotaToda() {
  const pts = restante.value
  if (!mapa || pts.length < 2) return
  seguindo.value = false
  const lngs = pts.map((p) => p[0])
  const lats = pts.map((p) => p[1])
  mapa.fitBounds(
    [
      [Math.min(...lngs), Math.min(...lats)],
      [Math.max(...lngs), Math.max(...lats)],
    ],
    { padding: 80, pitch: 30, bearing: 0, duration: 900 },
  )
}

// Marcadores: triagem, terminal e os avisos da estrada
let fixos: maplibregl.Marker[] = []
let marcAlertas: maplibregl.Marker[] = []
function ponto(lngLat: LngLat, texto: string, classe: string) {
  const el = document.createElement('div')
  el.className = `mk ${classe}`
  el.innerHTML = '<span class="mk-ponto"></span><span class="mk-texto"></span>'
  el.querySelector('.mk-texto')!.textContent = texto
  return new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -8] }).setLngLat(lngLat).addTo(mapa!)
}
watch(
  () => [pronto.value, triagem.value?.id, terminal.value?.id],
  () => {
    if (!mapa) return
    fixos.forEach((m) => m.remove())
    fixos = []
    if (triagem.value) fixos.push(ponto([triagem.value.lng, triagem.value.lat], triagem.value.nome, 'mk-patio'))
    if (terminal.value) fixos.push(ponto([terminal.value.lng, terminal.value.lat], `Destino · ${terminal.value.nome}`, 'mk-terminal'))
  },
)
const TIPO = {
  transito: { rotulo: 'Trânsito', icone: 'M3 17h18M5 17V9l3-4h8l3 4v8M7 13h2M15 13h2' },
  acidente: { rotulo: 'Acidente', icone: 'M12 3l9 16H3zM12 10v4M12 17h.01' },
  perigo: { rotulo: 'Perigo', icone: 'M12 2l3 7h7l-5.5 4.5L18 21l-6-4-6 4 1.5-7.5L2 9h7z' },
} as const
watch(
  () => [pronto.value, alertas.value],
  () => {
    if (!mapa) return
    marcAlertas.forEach((m) => m.remove())
    marcAlertas = alertas.value.map((a) => {
      const el = document.createElement('div')
      el.className = 'alerta-via'
      el.title = `${TIPO[a.tipo].rotulo} · ${hora(a.criadoEm)}`
      el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${TIPO[a.tipo].icone}"/></svg>`
      return new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([a.lng, a.lat]).addTo(mapa!)
    })
  },
  { deep: true },
)

function aoFicarPronto(m: maplibregl.Map, o: MapboxOverlay) {
  mapa = m
  overlay = o
  overlay.setProps({ effects: [LUZES] })
  m.on('zoom', () => (zoom.value = m.getZoom()))
  // o motorista mexeu no mapa com a mão: para de seguir até ele tocar em Recentralizar
  const largou = (e: { originalEvent?: unknown }) => e.originalEvent && (seguindo.value = false)
  m.on('dragstart', largou)
  m.on('rotatestart', largou)
  m.on('pitchstart', largou)
  zoom.value = m.getZoom()
  m.jumpTo({ zoom: 14.5, pitch: 55 })
  pronto.value = true
}
onBeforeUnmount(() => [...fixos, ...marcAlertas].forEach((m) => m.remove()))

// ---------- Avisar na estrada ----------
const avisando = ref<string | null>(null)
const msgAviso = ref('')
let timerMsg: number | undefined
async function avisar(tipo: AlertaVia['tipo']) {
  if (!aqui.value) return
  avisando.value = tipo
  try {
    await api.post('/motorista/alertas', { tipo, lat: aqui.value[1], lng: aqui.value[0] })
    msgAviso.value = `${TIPO[tipo].rotulo} avisado aqui. Obrigado!`
    await atualizarAlertas()
  } catch (e) {
    msgAviso.value = (e as Error).message
  } finally {
    avisando.value = null
    clearTimeout(timerMsg)
    timerMsg = window.setTimeout(() => (msgAviso.value = ''), 3500)
  }
}
const meus = computed(() => alertas.value.filter((a) => a.meu))
async function tirarAviso(a: AlertaVia) {
  await api.del(`/motorista/alertas/${a.id}`).catch(() => {})
  await atualizarAlertas()
}

const proximo = computed(() => (cam.value && JA_NA_TRIAGEM.includes(cam.value.status) ? terminal.value?.nome : triagem.value?.nome) ?? 'pátio de triagem')
const chegada = computed(() => (v.value ? hora(v.value.saidaReal ? v.value.chegadaPrevista : v.value.saidaSugerida) : '—'))
const detalhes = ref(false)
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

  <div v-else class="nav">
    <section class="mapa" aria-label="Mapa da rota">
      <MapaBase :centro="[-48.745, -26.272]" :zoom="8.5" @pronto="aoFicarPronto" />

      <!-- Faixa de navegação -->
      <div class="faixa" aria-live="polite">
        <div class="destino">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 18-7-4-7 4z" /></svg>
          <div>
            <p class="r">Siga para</p>
            <p class="lugar">{{ proximo }}</p>
          </div>
        </div>
        <div class="nums">
          <div><span class="tp-num">{{ restante.length > 1 ? Math.round(kmFaltam) : '—' }}</span><small>km</small></div>
          <div><span class="tp-num">{{ chegada }}</span><small>{{ v.saidaReal ? 'chegada' : 'saída' }}</small></div>
          <div v-if="v.fila"><span class="tp-num">{{ v.fila.naTriagem ?? v.fila.posicao }}º</span><small>na fila</small></div>
        </div>
      </div>

      <!-- Controles da câmera -->
      <div class="camera">
        <button v-if="!seguindo" type="button" class="tp-botao" @click="recentralizar">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v4M12 18v4M2 12h4M18 12h4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" /></svg>
          Recentralizar
        </button>
        <button type="button" class="tp-botao" @click="verRotaToda">Ver rota toda</button>
      </div>

      <!-- Avisar na estrada -->
      <div class="avisar" role="group" aria-label="Avisar na estrada">
        <button v-for="(t, k) in TIPO" :key="k" type="button" class="redondo" :disabled="!!avisando || !aqui" :aria-label="`Avisar ${t.rotulo.toLowerCase()} aqui`" @click="avisar(k)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="t.icone" /></svg>
          <span>{{ t.rotulo }}</span>
        </button>
      </div>
      <p v-if="msgAviso" class="toast" role="status">{{ msgAviso }}</p>

      <div v-if="!estado" class="carregando"><p class="tp-nota">Carregando o mapa…</p></div>
    </section>

    <!-- Detalhes (lateral no computador, gaveta no celular) -->
    <aside class="lado" :class="{ aberto: detalhes }" aria-label="Detalhes da viagem">
      <button type="button" class="puxador" :aria-expanded="detalhes" @click="detalhes = !detalhes">
        {{ detalhes ? 'Esconder detalhes' : 'Detalhes da viagem' }}
      </button>
      <div class="conteudo">
        <header>
          <h1>{{ v.terminal.nome }}</h1>
          <SeloStatus :status="v.status" />
        </header>
        <dl class="tp-dados">
          <div><dt>Caminhão</dt><dd class="tp-mono">{{ v.placa }}</dd></div>
          <div><dt>Saiu de</dt><dd>{{ v.origem }}</dd></div>
          <div><dt>Triagem</dt><dd>{{ triagem?.nome ?? '—' }}</dd></div>
          <div><dt>Janela no terminal</dt><dd class="tp-num">{{ v.janelaInicio ? `${hora(v.janelaInicio)}–${hora(v.janelaFim)}` : '—' }}</dd></div>
          <div><dt>Rota toda</dt><dd class="tp-num">{{ v.distanciaKm ? `${Math.round(v.distanciaKm)} km` : '—' }}<template v-if="v.tempoComTransitoMin"> · {{ minutos(v.tempoComTransitoMin) }}</template></dd></div>
          <div v-if="v.atrasoTransitoMin"><dt>Atraso por trânsito</dt><dd class="tp-num">{{ minutos(v.atrasoTransitoMin) }}</dd></div>
          <div v-if="v.fila"><dt>Fila</dt><dd>{{ v.fila.naTriagem ? `${v.fila.naTriagem}º na triagem` : `${v.fila.posicao}º de ${v.fila.total} no terminal` }}</dd></div>
        </dl>
        <section>
          <h2>Seus avisos na estrada</h2>
          <p v-if="!meus.length" class="tp-nota">Viu trânsito, acidente ou perigo? Toque no botão do mapa: o aviso fica no ponto onde você está por 2 horas e a transportadora fica sabendo.</p>
          <ul v-else class="tp-lista">
            <li v-for="a in meus" :key="a.id" class="meu">
              <span><strong>{{ TIPO[a.tipo].rotulo }}</strong> · {{ hora(a.criadoEm) }}</span>
              <button type="button" class="tp-link" @click="tirarAviso(a)">Tirar</button>
            </li>
          </ul>
        </section>
        <RouterLink to="/motorista" class="tp-link">← Voltar para Hoje</RouterLink>
      </div>
    </aside>
  </div>
</template>

<style src="../transportadora/padrao.css"></style>
<style scoped>
.nav {
  position: relative;
  display: flex;
  min-height: 0;
  overflow: hidden;
}
.mapa {
  position: relative;
  flex: 1;
  min-height: 0;
}
/* faixa preta no topo, como a instrução do Waze */
.faixa {
  position: absolute;
  top: 12px;
  left: 12px;
  right: 12px;
  z-index: 5;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 20px;
  max-width: 720px;
  padding: 14px 18px;
  border-radius: 18px;
  background: linear-gradient(180deg, #1f1f1f 0%, #000 100%);
  box-shadow: 0 10px 30px rgb(0 0 0 / 0.25);
  color: #fff;
}
.destino {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.destino svg {
  flex-shrink: 0;
  width: 30px;
  height: 30px;
  fill: #fff;
}
.destino p {
  margin: 0;
}
.r {
  color: #bdbdbd;
  font-size: 12px;
}
.lugar {
  overflow: hidden;
  font-size: 19px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nums {
  display: flex;
  gap: 18px;
}
.nums div {
  display: grid;
  justify-items: center;
}
.nums span {
  font-size: 22px;
  font-weight: 700;
  line-height: 1.1;
}
.nums small {
  color: #bdbdbd;
  font-size: 11px;
}
.camera {
  position: absolute;
  left: 12px;
  bottom: 24px;
  z-index: 5;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.camera svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
}
.avisar {
  position: absolute;
  right: 12px;
  bottom: 24px;
  z-index: 5;
  display: grid;
  gap: 10px;
}
.redondo {
  display: grid;
  justify-items: center;
  gap: 2px;
  width: 68px;
  padding: 10px 0 8px;
  border: 0;
  border-radius: 20px;
  background: #fff;
  box-shadow: 0 6px 18px rgb(0 0 0 / 0.2);
  color: #000;
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.15s ease;
}
.redondo:hover {
  transform: translateY(-2px);
}
.redondo:active {
  transform: scale(0.95);
}
.redondo:disabled {
  opacity: 0.5;
}
.redondo svg {
  width: 26px;
  height: 26px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.toast {
  position: absolute;
  left: 50%;
  bottom: 24px;
  z-index: 6;
  margin: 0;
  padding: 10px 16px;
  border-radius: 999px;
  background: #000;
  color: #fff;
  font-weight: 600;
  transform: translateX(-50%);
}
.carregando {
  position: absolute;
  inset: 0;
  z-index: 7;
  display: grid;
  place-items: center;
  background: rgb(255 255 255 / 0.8);
}

/* Detalhes: lateral fixa no computador, gaveta que sobe no celular */
.lado {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 8;
  max-height: 70%;
  overflow-y: auto;
  border-radius: 20px 20px 0 0;
  background: #fff;
  box-shadow: 0 -10px 30px rgb(0 0 0 / 0.15);
  transform: translateY(calc(100% - 48px));
  transition: transform 0.3s ease;
  font-size: 14px;
}
.lado.aberto {
  transform: none;
}
.puxador {
  width: 100%;
  height: 48px;
  border: 0;
  background: none;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.conteudo {
  display: grid;
  gap: 16px;
  padding: 0 16px 20px;
}
@media (min-width: 1024px) {
  .lado {
    position: static;
    width: 360px;
    max-height: none;
    flex-shrink: 0;
    border-radius: 0;
    box-shadow: none;
    border-left: 1px solid var(--color-borda);
    transform: none;
  }
  .puxador {
    display: none;
  }
  .conteudo {
    padding: 20px;
  }
  .camera,
  .avisar {
    bottom: 24px;
  }
}
@media (max-width: 1023px) {
  .camera,
  .avisar,
  .toast {
    bottom: 64px;
  }
}
header {
  display: grid;
  justify-items: start;
  gap: 6px;
}
header h1 {
  margin: 0;
  font-size: 22px;
}
h2 {
  margin: 0 0 8px;
  font-size: 16px;
}
.meu {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.tp-link {
  justify-self: start;
}
</style>

<style>
/* marcador de aviso na estrada (DOM do MapLibre, fora do escopo do componente) */
.alerta-via {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border: 3px solid #fff;
  border-radius: 50%;
  background: #000;
  box-shadow: 0 3px 10px rgb(0 0 0 / 0.3);
}
.alerta-via svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: #fff;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
