<script setup lang="ts">
// Ícones do Flaticon (UIcons, regular arredondado): <Icone nome="home" /> vira <i class="fi-rr-home">.
// O tamanho é o do texto em volta (font-size); a cor é a do texto (currentColor).
defineProps<{ nome: string }>()
</script>

<template>
  <i :class="`fi-rr-${nome}`" class="icone" aria-hidden="true" />
</template>

<style scoped>
.icone {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  line-height: 1;
}
</style>
