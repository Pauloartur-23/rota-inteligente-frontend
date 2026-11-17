<script setup lang="ts">
// Mapa base: MapLibre (estilo claro do OpenFreeMap, sem token) + overlay do deck.gl por cima.
// Fica isolado aqui para dar para trocar a base sem mexer nas camadas da operação.
import { MapboxOverlay } from '@deck.gl/mapbox'
import * as maplibregl from 'maplibre-gl'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { LngLat } from '../api'

const ESTILO = 'https://tiles.openfreemap.org/styles/positron'

const props = defineProps<{ centro: LngLat; zoom: number }>()
const emit = defineEmits<{ pronto: [mapa: maplibregl.Map, overlay: MapboxOverlay] }>()

const el = ref<HTMLDivElement>()
const falhou = ref(false)
let mapa: maplibregl.Map | null = null
let overlay: MapboxOverlay | null = null

onMounted(() => {
  try {
    mapa = new maplibregl.Map({ container: el.value!, style: ESTILO, center: props.centro, zoom: props.zoom, maxPitch: 70, attributionControl: { compact: true } })
  } catch {
    falhou.value = true // sem WebGL2 (ex.: navegador embutido do Claude Desktop)
    return
  }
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
