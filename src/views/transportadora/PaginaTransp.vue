<script setup lang="ts">
// Moldura comum das páginas da transportadora: título, subtítulo, ações à direita e o conteúdo.
defineProps<{ titulo: string; sub?: string }>()
</script>

<template>
  <main class="tp">
    <div class="tp-conteudo">
      <header class="tp-topo">
        <div>
          <h1>{{ titulo }}</h1>
          <p v-if="sub || $slots.sub" class="tp-sub"><slot name="sub">{{ sub }}</slot></p>
        </div>
        <div v-if="$slots.acoes" class="tp-acoes"><slot name="acoes" /></div>
      </header>
      <slot />
    </div>
  </main>
</template>

<style src="./padrao.css"></style>
