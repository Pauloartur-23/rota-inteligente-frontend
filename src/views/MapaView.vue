<script setup lang="ts">
// Mapa da operação: só o mapa. Os dados de cada perfil voltam nas interfaces deles (backend/DADOS-POR-PERFIL.md).
import { AmbientLight, DirectionalLight, LightingEffect, type PickingInfo } from '@deck.gl/core'
import { PathLayer, ScatterplotLayer } from '@deck.gl/layers'
import type { MapboxOverlay } from '@deck.gl/mapbox'
import { ScenegraphLayer } from '@deck.gl/mesh-layers'
import * as maplibregl from 'maplibre-gl'
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch, watchEffect } from 'vue'
import gsap from 'gsap'
import { entrarEmCascata, semMovimento } from '../animacoes'
import { api, type Caminhao, type Incidente, type LngLat } from '../api'
import MapaBase from '../components/MapaBase.vue'
import { EM_VIAGEM, rgba, STATUS } from '../status'
import { useOperacao } from '../stores/operacao'

const op = useOperacao()
const { estado } = storeToRefs(op)
op.conectar() // só o app conversa com o backend; o site público não abre o Socket.IO

// Prompt: centralizado entre São Francisco do Sul e Joinville, com zoom que mostre as origens distantes.
const CENTRO: LngLat = [-48.745, -26.272]
const VISTA_PORTO = { center: [-48.648, -26.258] as LngLat, zoom: 12.9, pitch: 50, bearing: -12 }
const MODELO = '/models/caminhao-low-poly.glb'
// Tamanho mínimo na tela, como os carros no app da Uber: 3 px por metro (~45 px de caminhão) com o zoom afastado
const PX_POR_METRO_MIN = 3
// Luz de dia para os materiais PBR do modelo: ambiente suave + sol vindo do noroeste
const LUZES = new LightingEffect({
  ambiente: new AmbientLight({ color: [255, 255, 255], intensity: 1.6 }),
  sol: new DirectionalLight({ color: [255, 250, 240], intensity: 2.4, direction: [1, 1, -2] }),
})

let mapa: maplibregl.Map | null = null
let overlay: MapboxOverlay | null = null
const pronto = ref(false)

const camadas = reactive({ rotas: true, br280: true, transito: false })
const incidentes = shallowRef<Incidente[]>([])
const incidenteAberto = shallowRef<Incidente | null>(null)
const temTomTom = computed(() => !!estado.value?.provedor.tomtom)

const emRota = (c: Caminhao) => c.status === 'liberado' || EM_VIAGEM.includes(c.status) || (c.status === 'no_patio' && c.progresso < 1)
const COR_TRECHO = { verde: [5, 148, 79, 230], amarelo: [255, 192, 67, 240], vermelho: [225, 25, 0, 240] } as const
const TRANSICAO = { getPosition: 900 } // o servidor manda 1 posição por segundo: o deck desliza entre elas

function montarCamadas() {
  const e = estado.value
  if (!e) return []
  const cams = e.caminhoes
  const out = []

  out.push(
    new ScatterplotLayer({
      id: 'cerca',
      data: [e.patio],
      getPosition: (p: typeof e.patio) => [p.lng, p.lat],
      getRadius: e.patio.raioKm * 1000,
      radiusUnits: 'meters',
      stroked: true,
      getFillColor: [255, 192, 67, 26],
      getLineColor: [201, 148, 0, 200],
      lineWidthUnits: 'pixels',
      getLineWidth: 1.5,
    }),
  )

  if (camadas.br280 && e.br280.length) {
    out.push(
      new PathLayer<LngLat[]>({ id: 'br280', data: [e.br280], getPath: (d) => d, getColor: [255, 105, 55, 80], getWidth: 14, widthUnits: 'pixels', capRounded: true, jointRounded: true }),
    )
  }

  if (camadas.rotas) {
    const comRota = cams.filter((c) => c.rota && emRota(c))
    out.push(
      new PathLayer<Caminhao>({
        id: 'rotas',
        data: [...new Map(comRota.map((c) => [c.rota!.linha, c])).values()],
        getPath: (c) => e.linhas[c.rota!.linha],
        // OSRM não conhece trânsito: rota neutra (preta, como no app da Uber); com trânsito a rota é verde
        getColor: (c) => (c.rota!.provedor === 'osrm' ? [0, 0, 0, 130] : [...COR_TRECHO.verde]),
        getWidth: 3.5,
        widthUnits: 'pixels',
        capRounded: true,
        jointRounded: true,
      }),
    )
    const trechos = new Map<string, { path: LngLat[]; cor: keyof typeof COR_TRECHO }>()
    for (const c of comRota)
      for (const t of c.rota!.trechos)
        if (t.cor !== 'verde') trechos.set(`${c.rota!.linha}:${t.i0}:${t.i1}:${t.cor}`, { path: e.linhas[c.rota!.linha].slice(t.i0, t.i1 + 1), cor: t.cor })
    if (trechos.size) {
      out.push(
        new PathLayer<{ path: LngLat[]; cor: keyof typeof COR_TRECHO }>({
          id: 'trechos',
          data: [...trechos.values()],
          getPath: (d) => d.path,
          getColor: (d) => [...COR_TRECHO[d.cor]],
          getWidth: 5,
          widthUnits: 'pixels',
          capRounded: true,
        }),
      )
    }
  }

  if (camadas.transito && incidentes.value.length) {
    out.push(
      new ScatterplotLayer<Incidente>({
        id: 'incidentes',
        data: incidentes.value,
        getPosition: (d) => [d.lng, d.lat],
        getRadius: 7,
        radiusUnits: 'pixels',
        stroked: true,
        getFillColor: [255, 255, 255, 255],
        getLineColor: [225, 25, 0, 255],
        lineWidthUnits: 'pixels',
        getLineWidth: 3,
        pickable: true,
      }),
    )
  }

  return out
}

// ---------- Caminhões (com giro suave) ----------

// O servidor manda o rumo novo uma vez por minuto simulado; aqui o rumo exibido gira até ele quadro a quadro,
// pelo lado mais curto, para o caminhão fazer a curva em vez de virar de uma vez.
const rumoVisto = new Map<number, number>()
const quadro = ref(0)
let raf = 0
let ultimoQuadro = performance.now()
function girar(t = performance.now()) {
  // ~90% do giro em 0,4 s, igual em telas de 60 Hz ou 165 Hz
  const fator = 1 - Math.exp(-(t - ultimoQuadro) / 170)
  ultimoQuadro = t
  let mexeu = false
  for (const c of estado.value?.caminhoes ?? []) {
    const atual = rumoVisto.get(c.id) ?? c.heading
    const falta = ((((c.heading - atual) % 360) + 540) % 360) - 180
    const passo = semMovimento() || Math.abs(falta) < 0.5 ? falta : falta * fator
    if (passo) {
      rumoVisto.set(c.id, atual + passo)
      mexeu = true
    } else if (!rumoVisto.has(c.id)) rumoVisto.set(c.id, atual)
  }
  if (mexeu) quadro.value++
  raf = requestAnimationFrame(girar)
}
raf = requestAnimationFrame(girar)

function camadasCaminhoes() {
  const cams = estado.value?.caminhoes ?? []
  const q = quadro.value // redesenha a orientação enquanto algum caminhão está girando
  return [
    // Modelo 3D em qualquer zoom, sobre um disco com a cor do status (o modelo mantém as cores dele)
    new ScatterplotLayer<Caminhao>({
      id: 'status',
      data: cams,
      getPosition: (c) => [c.lng, c.lat],
      getFillColor: (c) => rgba(STATUS[c.status].cor, 230),
      getRadius: 8,
      radiusUnits: 'pixels',
      stroked: true,
      getLineColor: [255, 255, 255, 255],
      lineWidthUnits: 'pixels',
      getLineWidth: 1.5,
      transitions: TRANSICAO,
    }),
    new ScenegraphLayer<Caminhao>({
      id: 'caminhoes-3d',
      data: cams,
      scenegraph: MODELO,
      getPosition: (c) => [c.lng, c.lat, 0],
      // glTF é Y para cima com a frente em +Z: roll 90 deixa em pé; a frente fica para o sul, daí 180 − rumo
      getOrientation: (c) => [0, 180 - (rumoVisto.get(c.id) ?? c.heading), 90],
      sizeScale: 1,
      sizeMinPixels: PX_POR_METRO_MIN,
      _lighting: 'pbr', // usa os materiais do .glb; precisa das LUZES (sem elas o modelo sai preto)
      transitions: TRANSICAO,
      updateTriggers: { getOrientation: q },
    }),
  ]
}

// As camadas de fundo só mudam com o estado; as dos caminhões também mudam a cada quadro do giro
const camadasBase = computed(montarCamadas)
watchEffect(() => {
  if (pronto.value && overlay) overlay.setProps({ layers: [...camadasBase.value, ...camadasCaminhoes()] })
})

// ---------- Vistas, marcadores e trânsito ----------

function verRegiao(duracao = 1200) {
  const e = estado.value
  if (!mapa || !e) return
  const pts: LngLat[] = [...e.empresas.map((x): LngLat => [x.lng, x.lat]), [e.patio.lng, e.patio.lat]]
  const dx = Math.max(...pts.map((p) => Math.abs(p[0] - CENTRO[0])))
  const dy = Math.max(...pts.map((p) => Math.abs(p[1] - CENTRO[1])))
  mapa.fitBounds(
    [
      [CENTRO[0] - dx, CENTRO[1] - dy],
      [CENTRO[0] + dx, CENTRO[1] + dy],
    ],
    { padding: 40, pitch: 0, bearing: 0, duration: duracao },
  )
}
const verPorto = () => mapa?.flyTo({ ...VISTA_PORTO, duration: 1400 })
function verBr280() {
  const linha = estado.value?.br280 ?? []
  if (!mapa || !linha.length) return
  const lngs = linha.map((p) => p[0])
  const lats = linha.map((p) => p[1])
  mapa.fitBounds(
    [
      [Math.min(...lngs), Math.min(...lats)],
      [Math.max(...lngs), Math.max(...lats)],
    ],
    { padding: 80, pitch: 45, bearing: -20, duration: 1400 },
  )
}

const VISTAS = [
  { id: 'regiao', rotulo: 'Região', ir: () => verRegiao() },
  { id: 'br280', rotulo: 'BR-280', ir: verBr280 },
  { id: 'porto', rotulo: 'Porto', ir: verPorto },
] as const
const vista = ref<(typeof VISTAS)[number]['id']>('regiao')

function elemento(classe: string, filhos: (Node | string)[]) {
  const el = document.createElement('div')
  el.className = classe
  for (const f of filhos) el.append(f)
  return el
}
function trecho(classe: string, texto: string) {
  const s = document.createElement('span')
  s.className = classe
  s.textContent = texto
  return s
}

let marcadores: maplibregl.Marker[] = []
const elTerminal = new Map<number, HTMLElement>()
let elRodovia: HTMLElement | null = null

function criarMarcadores() {
  const e = estado.value
  if (!mapa || !e) return
  for (const m of marcadores) m.remove()
  marcadores = []
  elTerminal.clear()
  const por = (el: HTMLElement, p: LngLat, anchor: maplibregl.PositionAnchor, offset: [number, number]) =>
    marcadores.push(new maplibregl.Marker({ element: el, anchor, offset }).setLngLat(p).addTo(mapa!))

  // Rótulo ao lado do ponto; vai para a esquerda quando há outra empresa logo a leste (Jaraguá, a 22 km de Joinville)
  for (const emp of e.empresas) {
    const vizinhaALeste = e.empresas.some((o) => o !== emp && o.lng > emp.lng && o.lng - emp.lng < 0.35 && Math.abs(o.lat - emp.lat) < 0.35)
    const rotulo = elemento('mk mk-empresa', [trecho('mk-letra', emp.nome.slice(-1)), trecho('mk-texto', emp.cidade), trecho('mk-sub mk-texto', emp.tipo)])
    por(elemento(`mk-ancora${vizinhaALeste ? ' esq' : ''}`, [rotulo]), [emp.lng, emp.lat], 'center', [0, 0])
  }
  por(elemento('mk mk-patio', [trecho('mk-letra', 'P'), 'Pátio de triagem', trecho('mk-sub', `cerca de ${e.patio.raioKm} km`)]), [e.patio.lng, e.patio.lat], 'right', [-14, 0])
  for (const t of e.terminais) {
    const el = elemento('mk mk-terminal', [trecho('mk-ponto', ''), t.nome])
    elTerminal.set(t.id, el)
    por(el, [t.lng, t.lat], 'left', [12, 0])
  }
  if (e.br280.length) {
    elRodovia = elemento('mk mk-rodovia', ['BR-280 · único acesso ao porto'])
    por(elRodovia, e.br280[Math.floor(e.br280.length * 0.4)], 'bottom', [0, -10])
  }
  atualizarMarcadores()
}

function atualizarMarcadores() {
  for (const t of estado.value?.terminais ?? []) elTerminal.get(t.id)?.classList.toggle('pausado', t.status === 'pausado')
  if (elRodovia) elRodovia.style.display = camadas.br280 ? '' : 'none'
}

// Seed/reset troca os ids: os marcadores são recriados quando terminais ou empresas mudam
watch(
  () => [pronto.value, estado.value?.terminais.map((t) => t.id).join(), estado.value?.empresas.map((x) => x.id).join()],
  () => pronto.value && criarMarcadores(),
)
watch(() => [estado.value?.terminais.map((t) => t.status).join(), camadas.br280], atualizarMarcadores)

let primeiraVista = true
watch([pronto, () => !!estado.value], ([ok, tem]) => {
  if (ok && tem && primeiraVista) {
    primeiraVista = false
    verRegiao(0)
  }
})

let timerIncidentes: number | undefined
async function buscarIncidentes() {
  try {
    incidentes.value = await api.get<Incidente[]>('/transito/incidentes')
  } catch {
    incidentes.value = []
  }
}
watch(
  () => camadas.transito,
  (ligado) => {
    if (!mapa) return
    clearInterval(timerIncidentes)
    if (ligado && !mapa.getSource('transito')) {
      mapa.addSource('transito', { type: 'raster', tiles: [`${location.origin}/api/transito/tiles/{z}/{x}/{y}`], tileSize: 256, maxzoom: 18 })
      const primeiroRotulo = mapa.getStyle().layers.find((l) => l.type === 'symbol')?.id
      mapa.addLayer({ id: 'transito', type: 'raster', source: 'transito', paint: { 'raster-opacity': 0.85 } }, primeiroRotulo)
      void buscarIncidentes()
      timerIncidentes = window.setInterval(buscarIncidentes, 5 * 60_000) // o backend também guarda 5 min de cache
    }
    if (!ligado && mapa.getLayer('transito')) {
      mapa.removeLayer('transito')
      mapa.removeSource('transito')
      incidentes.value = []
    }
  },
)

function aoClicar(info: PickingInfo) {
  incidenteAberto.value = info.layer?.id === 'incidentes' && info.object ? (info.object as Incidente) : null
}

function aoFicarPronto(m: maplibregl.Map, o: MapboxOverlay) {
  mapa = m
  overlay = o
  if (import.meta.env.DEV) Object.assign(window, { __mapa: m }) // inspeção pelo console durante o desenvolvimento
  overlay.setProps({
    effects: [LUZES],
    onClick: aoClicar,
    getCursor: ({ isHovering, isDragging }) => (isDragging ? 'grabbing' : isHovering ? 'pointer' : 'grab'),
  })
  const aoZoom = () => {
    m.getContainer().classList.toggle('zoom-regional', m.getZoom() < 10)
    m.getContainer().classList.toggle('zoom-longe', m.getZoom() < 8.8)
  }
  m.on('zoom', aoZoom)
  aoZoom()
  pronto.value = true
}

onBeforeUnmount(() => {
  clearInterval(timerIncidentes)
  cancelAnimationFrame(raf)
})

// Seletor de vistas: o marcador branco desliza até a opção escolhida
const seletor = ref<HTMLElement>()
const marcador = ref<HTMLElement>()
function escolher(v: (typeof VISTAS)[number], instantaneo = false) {
  if (!instantaneo) v.ir()
  vista.value = v.id
  const alvo = seletor.value?.querySelector<HTMLElement>(`[data-vista="${v.id}"]`)
  if (!alvo || !marcador.value) return
  const props = { x: alvo.offsetLeft, width: alvo.offsetWidth }
  if (instantaneo || semMovimento()) gsap.set(marcador.value, props)
  else gsap.to(marcador.value, { ...props, duration: 0.5, ease: 'power4.out', overwrite: 'auto' })
}

const cartao = ref<HTMLElement>()
onMounted(() => {
  escolher(VISTAS[0], true)
  entrarEmCascata(cartao.value!.querySelectorAll('.entra'), { y: 12, delay: 0.1 })
})
</script>

<template>
  <div class="flex min-h-0 flex-col gap-4 overflow-y-auto p-4 lg:flex-row lg:gap-5 lg:overflow-hidden">
    <!-- Cartão lateral no estilo da Uber -->
    <aside ref="cartao" class="flex max-h-full w-full shrink-0 flex-col self-start overflow-y-auto rounded-xl border border-borda bg-fundo lg:w-[440px]">
      <div class="entra grid h-[220px] place-items-center bg-fundo-2 text-[14px] text-tinta-3 lg:h-[200px]">Ilustração</div>
      <div class="flex flex-col gap-5 p-6">
        <div class="entra">
          <h1 class="text-[34px] leading-tight font-bold tracking-tight">Mapa da operação</h1>
          <p class="mt-3 text-[18px] leading-snug text-tinta-2">
            Acompanhe os caminhões a caminho do Porto de São Francisco do Sul. Cada um espera na origem e sai na hora certa, sem fila na BR-280.
          </p>
        </div>

        <div ref="seletor" class="entra relative grid grid-cols-3 rounded-lg bg-fundo-2 p-1" role="tablist" aria-label="Vista do mapa">
          <span ref="marcador" class="pointer-events-none absolute top-1 bottom-1 left-0 rounded-lg border-2 border-tinta bg-fundo" aria-hidden="true" />
          <button
            v-for="v in VISTAS"
            :key="v.id"
            :data-vista="v.id"
            role="tab"
            :aria-selected="vista === v.id"
            class="relative h-13 rounded-lg text-[17px] font-medium"
            @click="escolher(v)"
          >
            {{ v.rotulo }}
          </button>
        </div>

        <div class="entra flex flex-col gap-3">
          <button class="linha" :aria-pressed="camadas.rotas" @click="camadas.rotas = !camadas.rotas">
            <span class="size-2.5 rounded-full bg-tinta" />Rotas dos caminhões<span class="chave" />
          </button>
          <button class="linha" :aria-pressed="camadas.br280" @click="camadas.br280 = !camadas.br280">
            <span class="size-2.5 bg-tinta" />Trecho crítico da BR-280<span class="chave" />
          </button>
          <button
            class="linha"
            :aria-pressed="camadas.transito"
            :disabled="!temTomTom"
            :title="temTomTom ? 'Trânsito ao vivo e incidentes da TomTom' : 'Precisa da TOMTOM_API_KEY no backend'"
            @click="camadas.transito = !camadas.transito"
          >
            <span class="size-2.5 rotate-45 bg-tinta" />Trânsito ao vivo<span class="chave" />
          </button>
        </div>

        <button class="entra h-14 rounded-lg bg-fundo-3 text-[18px] font-medium text-tinta-3" disabled title="Login: em breve">Entrar para ver sua operação</button>
      </div>
    </aside>

    <!-- Mapa -->
    <section class="relative min-h-[60vh] flex-1 overflow-hidden rounded-xl lg:min-h-0" aria-label="Mapa da operação">
      <MapaBase :centro="CENTRO" :zoom="8.5" @pronto="aoFicarPronto" />

      <div v-if="incidenteAberto" class="cartao-flutuante absolute top-3 right-3 z-[6] w-[280px] p-4 text-[14px]">
        <div class="flex items-start justify-between gap-2">
          <strong>{{ incidenteAberto.via || 'Incidente' }}</strong>
          <button class="pilula w-8 justify-center px-0" aria-label="Fechar" @click="incidenteAberto = null">×</button>
        </div>
        <p class="mt-1">{{ incidenteAberto.descricao }}</p>
        <p v-if="incidenteAberto.atrasoMin" class="mt-1 text-tinta-2">Atraso: +{{ incidenteAberto.atrasoMin }} min</p>
      </div>

      <div v-if="!estado" class="absolute inset-0 z-20 grid place-items-center bg-fundo/80 text-center">
        <p v-if="op.erro" class="max-w-sm text-[14px]">
          Não deu para carregar a operação: {{ op.erro }}.<br /><span class="text-tinta-2">Confira se o backend está rodando (npm run dev).</span>
        </p>
        <p v-else class="text-[14px] text-tinta-2">Carregando a operação…</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
/* Linha de opção no jeito dos campos da Uber: cinza claro, marcador à esquerda, chave à direita */
.linha {
  display: flex;
  height: 56px;
  align-items: center;
  gap: 14px;
  border-radius: 8px;
  background: #f3f3f3;
  padding: 0 16px;
  text-align: left;
  font-size: 18px;
  color: #000;
}
.linha:disabled {
  color: #757575;
  cursor: not-allowed;
}
.chave {
  position: relative;
  margin-left: auto;
  height: 22px;
  width: 38px;
  border-radius: 999px;
  background: #cbcbcb;
  transition: background 0.25s;
}
.chave::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  height: 16px;
  width: 16px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.25);
  transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
}
.linha[aria-pressed='true'] .chave {
  background: #000;
}
.linha[aria-pressed='true'] .chave::after {
  transform: translateX(16px);
}
</style>
