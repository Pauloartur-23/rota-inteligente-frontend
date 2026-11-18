<script setup lang="ts">
// Mapa ao lado das páginas de um perfil (triagem, cliente): os locais da operação e só os caminhões escolhidos
// (`mostrar`), com as rotas de quem está a caminho. Com `centro`, abre nele; sem, enquadra os caminhões mostrados.
// Mesmas peças do mapa do porto (FilaMapa): marcadores, caminhões 3D e movimento.
import type { MapboxOverlay } from '@deck.gl/mapbox'
import { PathLayer } from '@deck.gl/layers'
import type * as maplibregl from 'maplibre-gl'
import { storeToRefs } from 'pinia'
import { computed, ref, watch, watchEffect } from 'vue'
import type { Caminhao, LngLat } from '../api'
import { camadasDosCaminhoes } from '../caminhao3d'
import { camadasDosLocais, chaveDosLocais, LUZES, marcadoresDaOperacao } from '../marcadores'
import { usarMovimento } from '../movimento'
import { chaveIds, COR_SEM_TRANSPORTADORA, coresDasTransportadoras, EM_VIAGEM, rgba } from '../status'
import { useOperacao } from '../stores/operacao'
import MapaBase from './MapaBase.vue'

const props = withDefaults(defineProps<{ mostrar: (c: Caminhao) => boolean; centro?: LngLat; zoom?: number; selecionado?: number | null }>(), {
  centro: undefined,
  zoom: 11.5,
  selecionado: null,
})

const op = useOperacao()
const { estado } = storeToRefs(op)
const zoom = ref(props.zoom)
const movimento = usarMovimento(estado, zoom)

let mapa: maplibregl.Map | null = null
let overlay: MapboxOverlay | null = null
const pronto = ref(false)

const cams = computed(() => (estado.value?.caminhoes ?? []).filter(props.mostrar).sort((a, b) => a.id - b.id))
const ids = computed(() => chaveIds(cams.value.map((c) => c.id)))
const cores = computed(() => coresDasTransportadoras(estado.value?.transportadoras ?? []))
const corDe = (c: Caminhao) => cores.value.get(c.transportadoraId ?? -1) ?? COR_SEM_TRANSPORTADORA

const camadas = computed(() => {
  const e = estado.value
  if (!e) return []
  const lista = cams.value
  // rotas só de quem está a caminho desta triagem (uma linha por rota)
  const chegando = [...new Map(lista.filter((c) => c.rota && EM_VIAGEM.includes(c.status)).map((c) => [c.rota!.linha, c])).values()]
  return [
    new PathLayer<Caminhao>({
      id: 'tri-rotas',
      data: chegando,
      getPath: (c) => e.linhas[c.rota!.linha],
      getColor: (c) => rgba(corDe(c), 190),
      updateTriggers: { getColor: cores.value },
      getWidth: 3,
      widthUnits: 'pixels',
      capRounded: true,
      jointRounded: true,
    }),
    ...camadasDosLocais(e, 'tri'),
    ...camadasDosCaminhoes({
      prefixo: 'tri',
      cams: lista,
      geracao: ids.value,
      quadro: movimento.quadro.value,
      zoom: zoom.value,
      onde: movimento.onde,
      escala: movimento.escala,
      rumo: (c) => movimento.onde(c).rumo ?? c.heading,
      corDaTransportadora: corDe,
      selecionado: props.selecionado,
    }),
  ]
})
watchEffect(() => {
  if (pronto.value && overlay) overlay.setProps({ layers: camadas.value })
})

// Ícones de porto, terminais e triagens (recriados quando algum local muda)
let marcadores: ReturnType<typeof marcadoresDaOperacao> | null = null
watch(
  () => [pronto.value, estado.value && chaveDosLocais(estado.value)],
  () => {
    if (!pronto.value || !mapa || !estado.value) return
    marcadores?.remover()
    marcadores = marcadoresDaOperacao(mapa, estado.value, { porto: true, terminal: true, triagem: true, transportadora: false })
  },
)

/** Sem centro fixo: enquadra os caminhões mostrados (um só: aproxima nele). */
function enquadrar(duracao = 900) {
  if (!mapa || props.centro || !cams.value.length) return
  const pts = cams.value.map((c) => movimento.onde(c).pos)
  if (pts.length === 1) return void mapa.flyTo({ center: pts[0], zoom: 12, duration: duracao })
  const lngs = pts.map((p) => p[0])
  const lats = pts.map((p) => p[1])
  mapa.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: 70, maxZoom: 12, duration: duracao })
}
// Mudou o conjunto de caminhões (outro pedido) ou o centro (outra triagem): reenquadra
watch(ids, () => enquadrar())
// (compara o valor: quem passa um array novo a cada render não faz a câmera voar sem motivo)
watch(
  () => props.centro?.join(),
  () => props.centro && mapa?.flyTo({ center: props.centro, zoom: props.zoom, duration: 800 }),
)

/** Leva a câmera até um caminhão (clique na lista). */
function voarPara(c: Caminhao) {
  mapa?.flyTo({ center: movimento.onde(c).pos, zoom: Math.max(mapa.getZoom(), 13), duration: 900 })
}
defineExpose({ voarPara })

function aoFicarPronto(m: maplibregl.Map, o: MapboxOverlay) {
  mapa = m
  overlay = o
  overlay.setProps({ effects: [LUZES] })
  const aoZoom = () => {
    zoom.value = m.getZoom()
    m.getContainer().classList.toggle('zoom-regional', m.getZoom() < 10)
    m.getContainer().classList.toggle('zoom-longe', m.getZoom() < 8.8)
  }
  m.on('zoom', aoZoom)
  aoZoom()
  if (props.centro) m.jumpTo({ center: props.centro, zoom: props.zoom })
  pronto.value = true
  enquadrar(0)
}
</script>

<template>
  <section class="relative min-h-[60vh] flex-1 overflow-hidden rounded-xl lg:min-h-0" aria-label="Mapa">
    <MapaBase :centro="centro ?? [-48.745, -26.272]" :zoom="centro ? zoom : 9" @pronto="aoFicarPronto" />
  </section>
</template>
