<script setup lang="ts">
// Mapa base: MapLibre (estilo claro do OpenFreeMap, sem token) + overlay do deck.gl por cima.
// Fica isolado aqui para dar para trocar a base sem mexer nas camadas da operação.
import { MapboxOverlay } from '@deck.gl/mapbox'
import * as maplibregl from 'maplibre-gl'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { LngLat } from '../api'

const ESTILO = 'https://tiles.openfreemap.org/styles/positron'
/** Inclinação inicial dos mapas (graus): vista 3D em vez de reto de cima. */
const INCLINACAO = 45
// Brasil (extremos: -74,0 a -34,8 de longitude, -33,8 a 5,3 de latitude) com ~2° de folga
const BRASIL: maplibregl.LngLatBoundsLike = [
  [-76, -36],
  [-32.5, 7.5],
]

// Tema no jeito do mapa da Uber: fundo cinza-azulado, ruas brancas, rodovias azul-acinzentadas, água azul-clara.
// Só recolore camadas do positron (os dados e os rótulos continuam os do OpenFreeMap).
const RODOVIA = '#a3abd0'
const TEMA: Record<string, Record<string, string>> = {
  background: { 'background-color': '#eceff4' },
  landuse_residential: { 'fill-color': '#e6e9f0' },
  park: { 'fill-color': '#dceadc' },
  landcover_wood: { 'fill-color': '#e2ebe2' },
  water: { 'fill-color': '#a8d3f7' },
  waterway: { 'line-color': '#a8d3f7' },
  building: { 'fill-color': '#e1e4eb' },
  highway_path: { 'line-color': '#ffffff' },
  highway_minor: { 'line-color': '#ffffff' },
  highway_major_casing: { 'line-color': '#d5d9e3' },
  highway_major_inner: { 'line-color': '#ffffff' },
  highway_major_subtle: { 'line-color': '#ffffff' },
  highway_motorway_casing: { 'line-color': '#8f98c0' },
  highway_motorway_inner: { 'line-color': RODOVIA },
  highway_motorway_subtle: { 'line-color': RODOVIA },
  highway_motorway_bridge_casing: { 'line-color': '#8f98c0' },
  highway_motorway_bridge_inner: { 'line-color': RODOVIA },
  tunnel_motorway_casing: { 'line-color': '#b9bfd9' },
  tunnel_motorway_inner: { 'line-color': '#d3d7ea' },
}

function aplicarTema(m: maplibregl.Map) {
  for (const [camada, pintura] of Object.entries(TEMA)) {
    if (!m.getLayer(camada)) continue // o estilo pode mudar de versão: camada que sumiu é só ignorada
    for (const [prop, valor] of Object.entries(pintura)) m.setPaintProperty(camada, prop as Parameters<typeof m.setPaintProperty>[1], valor)
  }
}

const props = defineProps<{ centro: LngLat; zoom: number }>()
const emit = defineEmits<{ pronto: [mapa: maplibregl.Map, overlay: MapboxOverlay] }>()

const el = ref<HTMLDivElement>()
const falhou = ref(false)
let mapa: maplibregl.Map | null = null
let overlay: MapboxOverlay | null = null

onMounted(() => {
  try {
    mapa = new maplibregl.Map({
      container: el.value!,
      style: ESTILO,
      center: props.centro,
      zoom: props.zoom,
      maxPitch: 70,
      pitch: INCLINACAO, // começa inclinado (3D), não visto de cima
      maxBounds: BRASIL, // não sai do Brasil nem afasta além dele
      attributionControl: { compact: true },
    })
  } catch {
    falhou.value = true // sem WebGL2 (ex.: navegador embutido do Claude Desktop)
    return
  }
  mapa.once('style.load', () => aplicarTema(mapa!))
  mapa.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right')
  overlay = new MapboxOverlay({ interleaved: false, layers: [] })
  mapa.addControl(overlay as unknown as maplibregl.IControl)
  mapa.once('load', () => emit('pronto', mapa!, overlay!))
})

onBeforeUnmount(() => {
  overlay?.finalize()
  mapa?.remove()
})
</script>

<template>
  <div class="relative h-full w-full">
    <!-- h-full, não absolute: o CSS do MapLibre fica fora das layers do Tailwind e força position: relative -->
    <div ref="el" class="h-full w-full" />
    <div v-if="falhou" class="absolute inset-0 grid place-items-center bg-fundo-2 p-6 text-center">
      <div class="max-w-sm">
        <p class="font-semibold">Este navegador não conseguiu abrir o mapa (WebGL2).</p>
        <p class="mt-1 text-sm text-tinta-2">Abra no Chrome, Edge ou Firefox com aceleração de hardware ligada.</p>
      </div>
    </div>
  </div>
</template>
