<script setup lang="ts">
import { useRoute } from 'vue-router'
import NavSuperior from './components/NavSuperior.vue'
import TrocaPerfilDemo from './components/TrocaPerfilDemo.vue'

const rota = useRoute()
</script>

<template>
  <!-- Site público: rola a página inteira e traz a própria nav -->
  <RouterView v-if="rota.meta.site" />
  <!-- App: barra superior fixa e a página ocupando o resto da tela -->
  <div v-else class="flex h-dvh flex-col bg-fundo text-tinta">
    <NavSuperior v-if="!rota.meta.semNav" />
    <RouterView class="min-h-0 flex-1" />
  </div>
  <TrocaPerfilDemo />
</template>
