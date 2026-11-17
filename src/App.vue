<script setup lang="ts">
import { onMounted } from 'vue'
import NavLateral from './components/NavLateral.vue'
import { useOperacao } from './stores/operacao'

const op = useOperacao()
onMounted(() => op.conectar())
</script>

<template>
  <div class="relative flex h-dvh bg-fundo text-tinta">
    <NavLateral />
    <RouterView class="min-w-0 flex-1" />
  </div>
</template>
