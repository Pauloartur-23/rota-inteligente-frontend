<script setup lang="ts">
import FilaMapa from '../../components/FilaMapa.vue'
import { usePainel } from '../../stores/painel'

defineProps<{ soDoTerminal?: boolean }>()
const p = usePainel()
</script>

<template>
  <div class="h-full min-h-[640px]">
    <FilaMapa v-if="!soDoTerminal" titulo="Fila completa" />
    <FilaMapa v-else-if="p.terminalId" :key="p.terminalId" :terminal-id="p.terminalId" :titulo="`Fila · ${p.terminal?.nome ?? 'terminal'}`" />
  </div>
</template>
