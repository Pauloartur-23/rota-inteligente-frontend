<script setup lang="ts">
// Mapa da operação: só o mapa. Os dados de cada perfil voltam nas interfaces deles (backend/DADOS-POR-PERFIL.md).
import { AmbientLight, DirectionalLight, LightingEffect, type PickingInfo } from '@deck.gl/core'
import { PathLayer, ScatterplotLayer } from '@deck.gl/layers'
import type { MapboxOverlay } from '@deck.gl/mapbox'
import * as maplibregl from 'maplibre-gl'
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch, watchEffect } from 'vue'
import gsap from 'gsap'
import { entrarEmCascata, semMovimento } from '../animacoes'
import { api, type Caminhao, type Incidente, type LngLat } from '../api'
import MapaBase from '../components/MapaBase.vue'
import { camadasDosLocais, chaveDosLocais, marcadoresDaOperacao } from '../marcadores'
import { chaveIds, COR_SEM_TRANSPORTADORA, coresDasTransportadoras, EM_VIAGEM, rgba, STATUS } from '../status'
import { camadasDosCaminhoes, ehGrupo, ZOOM_AGRUPAR } from '../caminhao3d'
import { usarMovimento } from '../movimento'
import { useOperacao } from '../stores/operacao'

const op = useOperacao()
const { estado } = storeToRefs(op)

// Prompt: centralizado entre São Francisco do Sul e Joinville, com zoom que mostre as origens distantes.
const CENTRO: LngLat = [-48.745, -26.272]
const VISTA_PORTO = { center: [-48.648, -26.258] as LngLat, zoom: 12.9, pitch: 50, bearing: -12 }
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

const cores = computed(() => coresDasTransportadoras(estado.value?.transportadoras ?? []))

function montarCamadas() {
  const e = estado.value
  if (!e) return []
  const cams = e.caminhoes
  const out = []

  out.push(...camadasDosLocais(e)) // cerca de cada triagem e o trecho triagem → terminal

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
        // uma cor por transportadora (quem faz a rota); o trânsito aparece por cima, nos trechos amarelos/vermelhos
        getColor: (c) => rgba(cores.value.get(c.transportadoraId ?? -1) ?? COR_SEM_TRANSPORTADORA, 200),
        updateTriggers: { getColor: cores.value },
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

// Posição: anda pela estrada quadro a quadro (movimento.ts). Rumo: gira até o da estrada (ou o do servidor,
// parado) pelo lado mais curto, para o caminhão fazer a curva em vez de virar de uma vez.
const zoom = ref(8.5)
const movimento = usarMovimento(estado, zoom)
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
    const alvo = movimento.onde(c).rumo ?? c.heading
    const atual = rumoVisto.get(c.id) ?? alvo
    const falta = ((((alvo - atual) % 360) + 540) % 360) - 180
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

// A animação do deck.gl liga a posição antiga à nova pelo índice: com outro conjunto de caminhões (dia recomeçado),
// camada nova, para ninguém deslizar 100 km em linha reta até o lugar de outro caminhão.
const geracao = computed(() => chaveIds((estado.value?.caminhoes ?? []).map((c) => c.id)))

function camadasCaminhoes() {
  const cams = estado.value?.caminhoes ?? []
  const q = quadro.value + movimento.quadro.value // redesenha enquanto algum caminhão anda ou gira
  // disco só de perto, tamanho pelo zoom e (teste) baú na cor da transportadora: caminhao3d.ts
  return camadasDosCaminhoes({
    prefixo: 'operacao',
    cams,
    geracao: geracao.value,
    quadro: q,
    zoom: zoom.value,
    onde: movimento.onde,
    rumo: (c) => rumoVisto.get(c.id) ?? c.heading,
    corDaTransportadora: (c) => cores.value.get(c.transportadoraId ?? -1) ?? COR_SEM_TRANSPORTADORA,
  })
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
  const pts: LngLat[] = [...e.empresas.map((x): LngLat => [x.lng, x.lat]), ...e.triagens.map((t): LngLat => [t.lng, t.lat]), [e.porto.lng, e.porto.lat]]
  const dx = Math.max(...pts.map((p) => Math.abs(p[0] - CENTRO[0])))
  const dy = Math.max(...pts.map((p) => Math.abs(p[1] - CENTRO[1])))
  mapa.fitBounds(
    [
      [CENTRO[0] - dx, CENTRO[1] - dy],
      [CENTRO[0] + dx, CENTRO[1] + dy],
    ],
    { padding: 40, pitch: 45, bearing: 0, duration: duracao }, // inclinado, não de cima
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

let marcadores: ReturnType<typeof marcadoresDaOperacao> | null = null
let rodovia: maplibregl.Marker | null = null
let elRodovia: HTMLElement | null = null

function criarMarcadores() {
  const e = estado.value
  if (!mapa || !e) return
  marcadores?.remover()
  rodovia?.remove()
  marcadores = marcadoresDaOperacao(mapa, e) // porto, terminais, triagens, transportadoras e clientes
  if (e.br280.length) {
    elRodovia = document.createElement('div')
    elRodovia.className = 'mk mk-rodovia'
    elRodovia.textContent = 'BR-280 · único acesso ao porto'
    rodovia = new maplibregl.Marker({ element: elRodovia, anchor: 'bottom', offset: [0, -10] }).setLngLat(e.br280[Math.floor(e.br280.length * 0.4)]).addTo(mapa)
  }
  atualizarMarcadores()
}

function atualizarMarcadores() {
  for (const t of estado.value?.terminais ?? []) marcadores?.terminais.get(t.id)?.classList.toggle('pausado', t.status === 'pausado')
  if (elRodovia) elRodovia.style.display = camadas.br280 ? '' : 'none'
}

// Seed/reset troca os ids e o porto pode mover os locais: os marcadores são recriados quando eles mudam
watch(
  () => [pronto.value, estado.value && chaveDosLocais(estado.value)],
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
  // grupo de caminhões de longe: aproxima nele até eles se separarem
  if (ehGrupo(info.object)) return void mapa?.flyTo({ center: info.object.pos, zoom: Math.max(mapa.getZoom() + 2, ZOOM_AGRUPAR), duration: 800 })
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
    zoom.value = m.getZoom()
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
  <div class="sem-barra flex min-h-0 flex-col gap-4 overflow-y-auto p-4 lg:flex-row lg:gap-5 lg:overflow-hidden">
    <!-- Coluna lateral lisa (como Locais): sem cartão em volta; o mapa à direita tem os cantos arredondados -->
    <aside ref="cartao" class="sem-barra flex max-h-full w-full shrink-0 flex-col self-start overflow-y-auto bg-fundo lg:w-[440px]">
      <div class="entra grid h-[220px] place-items-center rounded-xl bg-fundo-2 text-[14px] text-tinta-3 lg:h-[200px]">Ilustração</div>
      <div class="flex flex-col gap-5 pt-6">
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
          <ul v-if="camadas.rotas && estado?.transportadoras.length" class="-mt-1 flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-[13px] text-tinta-2" aria-label="Cor da rota de cada transportadora">
            <li v-for="t in estado.transportadoras" :key="t.id" class="inline-flex items-center gap-1.5">
              <span class="h-1 w-5 rounded-full" :style="{ background: cores.get(t.id) }" />{{ t.nome }}
            </li>
          </ul>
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
