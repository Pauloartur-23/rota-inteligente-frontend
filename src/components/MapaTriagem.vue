<script setup lang="ts">
// Mapa ao lado das páginas da triagem: os locais da operação e só os caminhões desta triagem (com as rotas de quem
// está chegando), centrado na triagem. Mesmas peças do mapa do porto (FilaMapa): marcadores, caminhões 3D e movimento.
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

const props = defineProps<{ triagemId: number }>()

const op = useOperacao()
const { estado } = storeToRefs(op)
const zoom = ref(11.5)
const movimento = usarMovimento(estado, zoom)

let mapa: maplibregl.Map | null = null
let overlay: MapboxOverlay | null = null
const pronto = ref(false)

const triagem = computed(() => estado.value?.triagens.find((t) => t.id === props.triagemId))
const centro = computed<LngLat>(() => (triagem.value ? [triagem.value.lng, triagem.value.lat] : [-48.745, -26.272]))
const cams = computed(() => (estado.value?.caminhoes ?? []).filter((c) => c.triagemId === props.triagemId).sort((a, b) => a.id - b.id))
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
      geracao: chaveIds(lista.map((c) => c.id)),
      quadro: movimento.quadro.value,
      zoom: zoom.value,
      onde: movimento.onde,
      escala: movimento.escala,
      rumo: (c) => movimento.onde(c).rumo ?? c.heading,
      corDaTransportadora: corDe,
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

// Troca de triagem (admin): voa até a nova
watch(centro, (c) => mapa?.flyTo({ center: c, zoom: 11.5, duration: 800 }))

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
  m.jumpTo({ center: centro.value, zoom: 11.5 })
  pronto.value = true
}
</script>

<template>
  <section class="relative min-h-[60vh] flex-1 overflow-hidden rounded-xl lg:min-h-0" aria-label="Mapa da triagem">
    <MapaBase :centro="centro" :zoom="11.5" @pronto="aoFicarPronto" />
  </section>
</template>
