<script setup lang="ts">
import { computed } from 'vue'

// Rota desenhada em SVG (sem mapa de fundo): trechos coloridos pelo trânsito e a posição atual do caminhão.
const props = defineProps<{ polyline: [number, number][]; trechos: { i0: number; i1: number; cor: string }[]; posicao: [number, number] }>()
const L = 320
const A = 180
const PAD = 10
const COR: Record<string, string> = { verde: '#05944f', amarelo: '#ffc043', vermelho: '#e11900' }

const desenho = computed(() => {
  const pts = props.polyline
  if (pts.length < 2) return null
  const lats = pts.map((p) => p[0])
  const lngs = pts.map((p) => p[1])
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)]
  const k = Math.min((L - 2 * PAD) / (maxLng - minLng || 1), (A - 2 * PAD) / (maxLat - minLat || 1))
  const xy = ([lat, lng]: [number, number]) => [PAD + (lng - minLng) * k, A - PAD - (lat - minLat) * k] as const
  const caminho = (i0: number, i1: number) =>
    pts
      .slice(i0, i1 + 1)
      .map((p, i) => `${i ? 'L' : 'M'}${xy(p).map((n) => n.toFixed(1)).join(' ')}`)
      .join('')
  const trechos = props.trechos.length ? props.trechos : [{ i0: 0, i1: pts.length - 1, cor: 'verde' }]
  return {
    trechos: trechos.map((t) => ({ d: caminho(t.i0, t.i1), cor: COR[t.cor] ?? '#757575' })),
    inicio: xy(pts[0]),
    fim: xy(pts[pts.length - 1]),
    agora: xy(props.posicao),
  }
})
</script>

<template>
  <svg v-if="desenho" :viewBox="`0 0 ${L} ${A}`" class="w-full rounded-lg bg-fundo-2" role="img" aria-label="Rota da viagem: verde livre, amarelo lento, vermelho parado">
    <path v-for="(t, i) in desenho.trechos" :key="i" :d="t.d" :stroke="t.cor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round" />
    <circle :cx="desenho.inicio[0]" :cy="desenho.inicio[1]" r="4" fill="#fff" stroke="#000" stroke-width="2" />
    <circle :cx="desenho.fim[0]" :cy="desenho.fim[1]" r="5" fill="#000" />
    <circle :cx="desenho.agora[0]" :cy="desenho.agora[1]" r="6" fill="#276ef1" stroke="#fff" stroke-width="2" />
  </svg>
  <p v-else class="text-tinta-2">Esta viagem ainda não tem rota calculada.</p>
</template>
