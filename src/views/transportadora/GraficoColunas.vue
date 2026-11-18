<script setup lang="ts">
import { computed } from 'vue'

// Colunas verticais (ex.: saídas por hora). A coluna marcada como "atual" fica preta, as outras cinza.
const props = defineProps<{ colunas: { rotulo: string; valor: number; atual?: boolean }[] }>()
const max = computed(() => Math.max(1, ...props.colunas.map((c) => c.valor)))
</script>

<template>
  <div class="colunas" role="img" :aria-label="colunas.map((c) => `${c.rotulo}: ${c.valor}`).join(', ')">
    <div v-for="c in colunas" :key="c.rotulo" class="col" :class="{ atual: c.atual }">
      <span class="n tp-num">{{ c.valor || '' }}</span>
      <span class="barra" :style="{ height: `${(c.valor / max) * 100}%` }" />
      <span class="r tp-num">{{ c.rotulo }}</span>
    </div>
  </div>
</template>

<style scoped>
.colunas {
  display: flex;
  align-items: stretch;
  justify-content: center;
  gap: 10px;
  height: 180px;
  padding-top: 4px;
  overflow-x: auto;
}
.col {
  display: grid;
  grid-template-rows: auto 1fr auto;
  flex: 0 1 64px;
  min-width: 28px;
  text-align: center;
}
.barra {
  align-self: end;
  min-height: 2px;
  border-radius: 8px 8px 3px 3px;
  background: var(--color-borda);
  transition: height 0.6s ease;
}
.col.atual .barra {
  background: var(--color-tinta);
}
.n {
  font-size: 12px;
  font-weight: 700;
}
.r {
  padding-top: 6px;
  color: var(--color-tinta-2);
  font-size: 11px;
}
.col.atual .r {
  color: var(--color-tinta);
  font-weight: 700;
}
</style>
