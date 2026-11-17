<script setup lang="ts">
// Navegação do site no padrão da apple.com: barra global fina e translúcida (rola junto com a página)
// e barra local do produto, que gruda no topo e ganha uma linha fina quando fica presa.
import { onBeforeUnmount, onMounted, ref } from 'vue'

const GLOBAL = [
  { rotulo: 'Visão geral', href: '#inicio' },
  { rotulo: 'O problema', href: '#problema' },
  { rotulo: 'Como funciona', href: '#como-funciona' },
  { rotulo: 'Para quem', href: '#para-quem' },
  { rotulo: 'Diferenciais', href: '#diferenciais' },
]
const LOCAL = [
  { rotulo: 'Visão geral', href: '#inicio' },
  { rotulo: 'Como funciona', href: '#como-funciona' },
  { rotulo: 'Perfis', href: '#para-quem' },
]

const presa = ref(false)
const sentinela = ref<HTMLElement>()
let obs: IntersectionObserver | null = null
onMounted(() => {
  obs = new IntersectionObserver(([e]) => (presa.value = !e.isIntersecting))
  obs.observe(sentinela.value!)
})
onBeforeUnmount(() => obs?.disconnect())
</script>

<template>
  <!-- Barra global -->
  <header class="global">
    <nav class="mx-auto flex h-11 max-w-[1024px] items-center justify-between px-4" aria-label="Site">
      <a href="#inicio" class="grid h-6 w-14 place-items-center rounded border border-dashed border-black/20 text-[10px] text-black/50" aria-label="Rota Inteligente">Logo</a>
      <ul class="hidden flex-1 items-center justify-evenly px-8 md:flex">
        <li v-for="l in GLOBAL" :key="l.href"><a :href="l.href" class="link-global">{{ l.rotulo }}</a></li>
        <li><RouterLink to="/mapa" class="link-global">Mapa ao vivo</RouterLink></li>
      </ul>
      <div class="flex items-center gap-5">
        <span class="text-black/50" title="Entrar: em breve" aria-label="Entrar (em breve)">
          <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" class="fill-none stroke-current stroke-[1.8]">
            <path d="M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM5 20a7 7 0 0 1 14 0" stroke-linecap="round" />
          </svg>
        </span>
        <span class="text-black/80 md:hidden" aria-label="Menu (em breve)">
          <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" class="fill-none stroke-current stroke-[1.8]">
            <path d="M4 8h16M4 16h16" stroke-linecap="round" />
          </svg>
        </span>
      </div>
    </nav>
  </header>

  <span ref="sentinela" class="block h-px" aria-hidden="true" />

  <!-- Barra local (gruda no topo) -->
  <div class="local" :class="presa && 'presa'">
    <div class="mx-auto flex h-[52px] max-w-[1024px] items-center justify-between px-4">
      <a href="#inicio" class="text-[21px] font-semibold tracking-[0.011em] text-[#1d1d1f]">Rota Inteligente</a>
      <div class="flex items-center gap-6">
        <a v-for="(l, i) in LOCAL" :key="l.href" :href="l.href" class="hidden text-[12px] sm:inline" :class="i === 0 ? 'text-black/50' : 'text-black/80 hover:text-[#0066cc]'">
          {{ l.rotulo }}
        </a>
        <RouterLink to="/mapa" class="rounded-full bg-black px-[11px] py-1 text-[12px] font-normal text-white">Ver o mapa</RouterLink>
      </div>
    </div>
  </div>
</template>

<style scoped>
.global {
  position: relative;
  z-index: 30;
  background: rgb(250 250 252 / 0.8);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
}
.link-global {
  font-size: 12px;
  letter-spacing: -0.01em;
  color: rgb(0 0 0 / 0.8);
  transition: color 0.24s;
}
.link-global:hover {
  color: #000;
}
.local {
  position: sticky;
  top: 0;
  z-index: 29;
  margin-top: -1px;
  background: rgb(251 251 253 / 0.8);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  box-shadow: inset 0 -1px 0 transparent;
  transition: box-shadow 0.3s;
}
.local.presa {
  box-shadow: inset 0 -1px 0 rgb(0 0 0 / 0.16);
}
</style>
