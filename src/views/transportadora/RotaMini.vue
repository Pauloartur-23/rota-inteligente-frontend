<script setup lang="ts">
import { computed } from 'vue'

// Rota desenhada em SVG (sem mapa de fundo), em preto e cinza: trânsito livre em linha fina,
// lento tracejado e parado grosso. Círculo vazio = origem, quadrado = pátio, círculo cheio = caminhão.
const props = defineProps<{ polyline: [number, number][]; trechos: { i0: number; i1: number; cor: string }[]; posicao: [number, number] }>()
const L = 320
const A = 180
const PAD = 12
const TRACO: Record<string, { w: number; dash?: string }> = { verde: { w: 2.5 }, amarelo: { w: 3, dash: '6 4' }, vermelho: { w: 5 } }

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
    base: caminho(0, pts.length - 1),
    trechos: trechos.map((t) => ({ d: caminho(t.i0, t.i1), ...(TRACO[t.cor] ?? TRACO.verde) })),
    inicio: xy(pts[0]),
    fim: xy(pts[pts.length - 1]),
    agora: xy(props.posicao),
  }
})
</script>

<template>
  <figure v-if="desenho" class="rota">
    <svg :viewBox="`0 0 ${L} ${A}`" role="img" aria-label="Rota da viagem até o pátio de triagem">
      <path :d="desenho.base" stroke="#e2e2e2" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      <path
        v-for="(t, i) in desenho.trechos"
        :key="i"
        :d="t.d"
        stroke="#000"
        :stroke-width="t.w"
        :stroke-dasharray="t.dash"
        fill="none"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <circle :cx="desenho.inicio[0]" :cy="desenho.inicio[1]" r="5" fill="#fff" stroke="#000" stroke-width="2" />
      <rect :x="desenho.fim[0] - 5" :y="desenho.fim[1] - 5" width="10" height="10" fill="#000" />
      <circle :cx="desenho.agora[0]" :cy="desenho.agora[1]" r="7" fill="#000" stroke="#fff" stroke-width="2.5" />
    </svg>
    <figcaption>
      <span><i class="l livre" /> Livre</span>
      <span><i class="l lento" /> Lento</span>
      <span><i class="l parado" /> Parado</span>
      <span><i class="p" /> Caminhão</span>
    </figcaption>
  </figure>
  <p v-else class="tp-nota">Esta viagem ainda não tem rota calculada.</p>
</template>

<style scoped>
.rota {
  display: grid;
  gap: 8px;
  margin: 0;
}
svg {
  width: 100%;
  border-radius: 12px;
  background: var(--color-fundo-2);
}
figcaption {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  color: var(--color-tinta-2);
  font-size: 12px;
}
figcaption span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.l {
  display: inline-block;
  width: 18px;
  border-top: 2px solid #000;
}
.l.lento {
  border-top-style: dashed;
}
.l.parado {
  border-top-width: 5px;
}
.p {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #000;
}
</style>
