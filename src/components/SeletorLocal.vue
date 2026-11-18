<script setup lang="ts">
// Escolhe um ponto no mapa: busca pelo endereço (Nominatim pelo backend), clique no mapa ou arraste o ícone.
// O ponto vira o ícone no mapa da operação e a base do cálculo das rotas.
import type { MapboxOverlay } from '@deck.gl/mapbox'
import * as maplibregl from 'maplibre-gl'
import { ref, watch } from 'vue'
import { api, type LngLat, type ResultadoGeo } from '../api'
import { icone, type TipoLocal } from '../marcadores'
import MapaBase from './MapaBase.vue'

const ponto = defineModel<{ lat: number; lng: number } | null>({ required: true })
const props = defineProps<{ tipo: TipoLocal; enderecoInicial?: string }>()
const emit = defineEmits<{ endereco: [texto: string] }>()

const SFS: LngLat = [-48.64, -26.25]
const busca = ref(props.enderecoInicial ?? '')
const resultados = ref<ResultadoGeo[]>([])
const buscando = ref(false)
const erro = ref('')

let mapa: maplibregl.Map | null = null
let marcador: maplibregl.Marker | null = null

function colocar(lat: number, lng: number, voar = false) {
  ponto.value = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 }
  if (voar) mapa?.flyTo({ center: [lng, lat], zoom: Math.max(mapa.getZoom(), 13), duration: 800 })
}

function desenhar() {
  if (!mapa) return
  if (!ponto.value) {
    marcador?.remove()
    marcador = null
    return
  }
  if (!marcador) {
    const el = document.createElement('div')
    el.className = `mk mk-local mk-${props.tipo} cursor-grab`
    el.style.pointerEvents = 'auto'
    el.append(icone(props.tipo))
    marcador = new maplibregl.Marker({ element: el, draggable: true, anchor: 'left', offset: [-14, 0] })
      .setLngLat([ponto.value.lng, ponto.value.lat])
      .addTo(mapa)
    marcador.on('dragend', () => {
      const p = marcador!.getLngLat()
      colocar(p.lat, p.lng)
    })
  } else marcador.setLngLat([ponto.value.lng, ponto.value.lat])
}
watch(ponto, desenhar)

function aoFicarPronto(m: maplibregl.Map, _o: MapboxOverlay) {
  mapa = m
  m.on('click', (e) => colocar(e.lngLat.lat, e.lngLat.lng))
  if (ponto.value) m.jumpTo({ center: [ponto.value.lng, ponto.value.lat], zoom: 13 })
  desenhar()
}

async function buscar() {
  if (busca.value.trim().length < 3) return
  buscando.value = true
  erro.value = ''
  try {
    resultados.value = await api.get<ResultadoGeo[]>(`/geocode?q=${encodeURIComponent(busca.value.trim())}`)
    if (!resultados.value.length) erro.value = 'Nada encontrado. Tente com a cidade, ou clique direto no mapa.'
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    buscando.value = false
  }
}
function escolher(r: ResultadoGeo) {
  colocar(r.lat, r.lng, true)
  emit('endereco', r.nome)
  resultados.value = []
}
</script>

<template>
  <div class="seletor-local flex flex-col gap-2">
    <div class="flex gap-2">
      <input v-model="busca" class="campo" type="search" placeholder="Buscar endereço ou cidade" aria-label="Buscar endereço no mapa" @keydown.enter.prevent="buscar" />
      <button type="button" class="botao-2 shrink-0" :disabled="buscando" @click="buscar">{{ buscando ? 'Buscando…' : 'Buscar' }}</button>
    </div>
    <ul v-if="resultados.length" class="overflow-hidden rounded-lg border border-borda text-[13px]">
      <li v-for="r in resultados" :key="`${r.lat},${r.lng}`">
        <button type="button" class="w-full px-3 py-2 text-left hover:bg-fundo-2" @click="escolher(r)">{{ r.nome }}</button>
      </li>
    </ul>
    <p v-if="erro" class="text-[13px] text-perigo">{{ erro }}</p>
    <div class="h-[260px] overflow-hidden rounded-lg border border-borda">
      <MapaBase :centro="ponto ? [ponto.lng, ponto.lat] : SFS" :zoom="ponto ? 13 : 9" @pronto="aoFicarPronto" />
    </div>
    <p class="num text-[12px] text-tinta-3">
      {{ ponto ? `Ponto: ${ponto.lat.toFixed(5)}, ${ponto.lng.toFixed(5)} · arraste o ícone para ajustar` : 'Clique no mapa para marcar o local.' }}
    </p>
  </div>
</template>
