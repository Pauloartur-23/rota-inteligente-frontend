<script setup lang="ts">
// Botão único do site, no estilo do botão do framer.com/state-of-sites-2026 (medido na página):
// pílula de vidro (fundo translúcido, blur, brilho interno), texto de 15 px peso 500; ao passar o mouse
// cada letra rola para baixo e a cópia entra por cima, uma após a outra. Aqui soma-se o preenchimento branco
// que sobe e o texto que vira preto.
// `to` = rota (RouterLink), `href` = âncora/link, nenhum dos dois = <button>. `claro` = para fundo escuro.
import { RouterLink } from 'vue-router'

defineProps<{ texto: string; to?: string; href?: string; claro?: boolean; disabled?: boolean }>()
</script>

<template>
  <component :is="to ? RouterLink : href ? 'a' : 'button'" :to="to" :href="href" :disabled="disabled || undefined" class="btn" :class="{ claro }">
    <span class="btn-t" aria-hidden="true">
      <span v-for="(c, i) in texto" :key="i" class="btn-l" :data-l="c === ' ' ? ' ' : c" :style="{ '--i': i }">{{ c === ' ' ? ' ' : c }}</span>
    </span>
    <span class="sr-only">{{ texto }}</span>
  </component>
</template>

<style scoped>
.btn {
  --ease: cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  display: inline-flex;
  height: 46px;
  align-items: center;
  justify-content: center;
  padding: 0 26px;
  overflow: hidden;
  isolation: isolate;
  border: 1.5px solid transparent;
  border-radius: 999px;
  background: rgb(10 10 10 / 0.92);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.18), inset -126px 9px 9px rgb(255 255 255 / 0.03);
  backdrop-filter: blur(5px);
  -webkit-backdrop-filter: blur(5px);
  color: #fff;
  font: 500 15px/1 var(--font-sans);
  letter-spacing: -0.005em;
  white-space: nowrap;
  cursor: pointer;
  transition:
    color 0.3s var(--ease),
    border-color 0.3s var(--ease),
    transform 0.2s var(--ease);
}
/* Fundo claro da variante para seção escura: vidro branco a 10% */
.btn.claro {
  background: rgb(255 255 255 / 0.1);
}
/* Preenchimento branco que sobe de baixo */
.btn::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  background: #fff;
  transform: translateY(102%);
  transition: transform 0.45s var(--ease);
}
.btn-t {
  display: inline-flex;
  overflow: hidden;
  /* respiro para não cortar descendentes (g, p) e acentos durante a rolagem */
  padding: 3px 0;
  margin: -3px 0;
}
.btn-l {
  position: relative;
  display: inline-block;
  white-space: pre;
  transition: transform 0.45s var(--ease);
  transition-delay: calc(var(--i) * 14ms);
}
/* A cópia que entra por cima */
.btn-l::after {
  content: attr(data-l);
  position: absolute;
  left: 0;
  top: -130%;
  white-space: pre;
}

.btn:hover:not([disabled]),
.btn:focus-visible {
  color: #000;
}
.btn:not(.claro):hover:not([disabled]),
.btn:not(.claro):focus-visible {
  border-color: #000;
}
.btn:hover:not([disabled])::before,
.btn:focus-visible::before {
  transform: translateY(0);
}
.btn:hover:not([disabled]) .btn-l,
.btn:focus-visible .btn-l {
  transform: translateY(130%);
}
.btn:active:not([disabled]) {
  transform: scale(0.97);
}
.btn[disabled] {
  cursor: not-allowed;
  opacity: 0.4;
}

@media (prefers-reduced-motion: reduce) {
  .btn-l {
    transition: none;
  }
  .btn:hover:not([disabled]) .btn-l,
  .btn:focus-visible .btn-l {
    transform: none;
  }
  .btn-l::after {
    display: none;
  }
}
</style>
