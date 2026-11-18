<script setup lang="ts">
import { onMounted } from 'vue'
import NavSuperior from './components/NavSuperior.vue'
import { useOperacao } from './stores/operacao'

const op = useOperacao()
onMounted(() => op.conectar())
</script>

<template>
  <div class="flex h-dvh flex-col bg-fundo text-tinta">
    <NavSuperior />
    <RouterView class="min-h-0 flex-1" />
  </div>
</template>
