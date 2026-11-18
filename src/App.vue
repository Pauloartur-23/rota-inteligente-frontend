<script setup lang="ts">
import { onMounted } from 'vue'
import { useRoute } from 'vue-router'
import NavSuperior from './components/NavSuperior.vue'
import { useOperacao } from './stores/operacao'

const op = useOperacao()
const rota = useRoute()
onMounted(() => op.conectar())
</script>

<template>
  <div class="flex h-dvh flex-col bg-fundo text-tinta">
    <header v-if="rota.meta.soLogo" class="flex h-16 shrink-0 items-center border-b border-borda bg-fundo px-4">
      <!-- placeholder da marca -->
      <span class="grid h-9 w-[104px] place-items-center rounded-lg border border-dashed border-borda text-[12px] font-medium text-tinta-3">Logo</span>
    </header>
    <NavSuperior v-else />
    <RouterView class="min-h-0 flex-1" />
  </div>
</template>
