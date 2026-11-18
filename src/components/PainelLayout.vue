<script setup lang="ts">
// Áreas do Porto e do Terminal: carrega e acompanha o painel (store) enquanto alguma página delas está aberta.
// As seções são abas na barra de cima (NavSuperior: ABAS_DA_CONTA), como nas outras contas.
import { onBeforeUnmount } from 'vue'
import { usePainel } from '../stores/painel'

const p = usePainel()
onBeforeUnmount(p.acompanhar())
</script>

<template>
  <main class="sem-barra min-h-0 flex-1 overflow-y-auto p-4">
    <p v-if="p.erro" class="mb-4 rounded-lg bg-perigo-fundo p-3 text-[13px] text-perigo">Sem conexão com o backend: {{ p.erro }}</p>
    <RouterView />
  </main>
</template>
