<script setup lang="ts">
import { computed } from 'vue'

// Rosca em tons de preto e cinza, com o total no meio e a legenda ao lado.
const props = defineProps<{ partes: { rotulo: string; valor: number }[]; centro?: string }>()
const TONS = ['#000000', '#545454', '#9e9e9e', '#d6d6d6', '#eeeeee']
const R = 42
const C = 2 * Math.PI * R
const total = computed(() => props.partes.reduce((s, p) => s + p.valor, 0))
const arcos = computed(() => {
  let ini = 0
  return props.partes.map((p, i) => {
    const frac = total.value ? p.valor / total.value : 0
    const a = { ...p, cor: TONS[i % TONS.length], tam: frac * C, ini: ini * C, pct: Math.round(frac * 100) }
    ini += frac
    return a
  })
})
</script>

<template>
  <div class="rosca">
    <svg viewBox="0 0 100 100" role="img" :aria-label="partes.map((p) => `${p.rotulo}: ${p.valor}`).join(', ')">
      <circle cx="50" cy="50" :r="R" fill="none" stroke="#eeeeee" stroke-width="12" />
      <circle
        v-for="a in arcos"
        :key="a.rotulo"
        cx="50"
        cy="50"
        :r="R"
        fill="none"
        :stroke="a.cor"
        stroke-width="12"
        :stroke-dasharray="`${a.tam} ${C - a.tam}`"
        :stroke-dashoffset="-a.ini"
        transform="rotate(-90 50 50)"
        class="arco"
      />
      <text x="50" y="48" text-anchor="middle" class="valor">{{ total }}</text>
      <text x="50" y="62" text-anchor="middle" class="rotulo">{{ centro ?? 'total' }}</text>
    </svg>
    <ul class="legenda">
      <li v-for="a in arcos" :key="a.rotulo">
        <i :style="{ background: a.cor }" aria-hidden="true" />
        <span>{{ a.rotulo }}</span>
        <strong class="tp-num">{{ a.valor }}</strong>
        <span class="tp-fraco tp-num">{{ a.pct }}%</span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.rosca {
  display: grid;
  grid-template-columns: 132px 1fr;
  align-items: center;
  gap: 20px;
}
svg {
  width: 132px;
  height: 132px;
}
.arco {
  transition: stroke-dasharray 0.6s ease, stroke-dashoffset 0.6s ease;
}
.valor {
  font-size: 20px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.rotulo {
  fill: #545454;
  font-size: 9px;
}
.legenda {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.legenda li {
  display: grid;
  grid-template-columns: 12px 1fr auto 3rem;
  align-items: center;
  gap: 8px;
}
.legenda i {
  width: 12px;
  height: 12px;
  border-radius: 4px;
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.08);
}
.legenda .tp-fraco {
  text-align: right;
}
@media (max-width: 420px) {
  .rosca {
    grid-template-columns: 1fr;
    justify-items: center;
  }
  .legenda {
    width: 100%;
  }
}
</style>
