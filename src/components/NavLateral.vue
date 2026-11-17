<script setup lang="ts">
// Navegação lateral flutuante. Só o Mapa existe; os perfis são placeholders até o login e as interfaces de cada um.
import gsap from 'gsap'
import { onMounted, ref } from 'vue'
import { entrarEmCascata, semMovimento } from '../animacoes'

const PERFIS = [
  { rotulo: 'Motorista', icone: 'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20a7.5 7.5 0 0 1 15 0' },
  { rotulo: 'Cliente', icone: 'M4 8h16v12H4zM8 8V5h8v3M4 13h16' },
  { rotulo: 'Transpor­tadora', icone: 'M2 7h11v9H2zM13 10h4.5l3.5 3.5V16h-8M6 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01' },
  { rotulo: 'Porto', icone: 'M12 4v16M8 7h8M12 4a2 2 0 1 0 0-.01M5 13a7 7 0 0 0 14 0' },
]

const nav = ref<HTMLElement>()
const realce = ref<HTMLElement>()

// Um único realce cinza desliza até o item sob o mouse (em vez de cada botão trocar de fundo)
function irPara(e: PointerEvent) {
  const item = (e.target as HTMLElement).closest<HTMLElement>('.item')
  if (!item || !realce.value) return
  const props = { y: item.offsetTop, height: item.offsetHeight, opacity: 1 }
  if (semMovimento()) gsap.set(realce.value, props)
  else gsap.to(realce.value, { ...props, duration: 0.45, ease: 'power4.out', overwrite: 'auto' })
}
function sair() {
  if (realce.value) gsap.to(realce.value, { opacity: 0, duration: 0.3, ease: 'power2.out' })
}

onMounted(() => {
  entrarEmCascata(nav.value!.querySelectorAll('.entra'), { x: -14 })
})
</script>

<template>
  <nav
    ref="nav"
    class="cartao-flutuante absolute top-3 bottom-3 left-3 z-10 flex w-[76px] flex-col items-center gap-1 rounded-2xl py-3"
    aria-label="Navegação principal"
    @pointerover="irPara"
    @pointerleave="sair"
  >
    <span ref="realce" class="pointer-events-none absolute top-0 left-[7px] w-[62px] rounded-xl bg-fundo-2 opacity-0" aria-hidden="true" />

    <!-- placeholder do logo -->
    <span class="entra relative mb-2 grid size-10 place-items-center rounded-xl border border-dashed border-borda text-[10px] font-medium text-tinta-3">Logo</span>

    <RouterLink to="/mapa" class="item entra" active-class="ativo">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14" /></svg>
      Mapa
    </RouterLink>

    <span class="entra relative my-1 h-px w-8 bg-borda" />

    <span v-for="p in PERFIS" :key="p.rotulo" class="item entra text-tinta-3" aria-disabled="true" :title="`${p.rotulo.replace('­', '')}: em breve`">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="p.icone" /></svg>
      {{ p.rotulo }}
    </span>

    <!-- idioma e login ficam no pé da nav -->
    <span class="item entra mt-auto text-tinta-2" title="Idioma">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></svg>
      PT
    </span>
    <span class="item entra text-tinta-3" aria-disabled="true" title="Login: em breve">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h5v16h-5M10 8l4 4-4 4M14 12H4" /></svg>
      Entrar
    </span>
  </nav>
</template>

<style scoped>
.item {
  position: relative; /* fica acima do realce deslizante */
  display: flex;
  width: 62px;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  border-radius: 12px;
  padding: 7px 2px;
  font-size: 11px;
  font-weight: 500;
  line-height: 1.15;
  text-align: center;
  hyphens: manual;
}
a.item {
  color: #000;
}
.item svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.item.ativo {
  background: #000;
  color: #fff;
}
</style>
