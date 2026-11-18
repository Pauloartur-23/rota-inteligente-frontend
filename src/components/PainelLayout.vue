<script setup lang="ts">
// Dashboard claro com navegação lateral (DESIGN.md): usado pela área do Porto. O Terminal usa `semLateral`
// (as seções viram abas na barra de cima, como as outras contas) e só aproveita o carregamento do painel.
import { onBeforeUnmount } from 'vue'
import { usePainel } from '../stores/painel'
import { useSessao } from '../stores/sessao'

defineProps<{ titulo: string; subtitulo: string; links: { to: string; rotulo: string; icone: string }[]; escolherTerminal?: boolean; semLateral?: boolean }>()

const p = usePainel()
const sessao = useSessao()
onBeforeUnmount(p.acompanhar())
</script>

<template>
  <div class="flex min-h-0 flex-col lg:flex-row">
    <aside v-if="!semLateral" class="flex shrink-0 flex-col gap-1 border-borda p-4 lg:w-[248px] lg:border-r">
      <p class="text-[22px] leading-tight font-bold">{{ titulo }}</p>
      <p class="mb-3 text-[13px] text-tinta-2">{{ subtitulo }}</p>

      <label v-if="escolherTerminal && sessao.usuario?.perfil === 'admin'" class="mb-3 flex flex-col gap-1.5">
        <span class="rotulo">Terminal</span>
        <select v-model="p.terminalId" class="campo">
          <option v-for="t in p.painel?.terminais ?? []" :key="t.id" :value="t.id">{{ t.nome }}</option>
        </select>
      </label>

      <nav class="flex gap-1 overflow-x-auto lg:flex-col" :aria-label="`Seções: ${titulo}`">
        <RouterLink v-for="l in links" :key="l.to" :to="l.to" class="item" active-class="ativo">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="l.icone" /></svg>
          {{ l.rotulo }}
        </RouterLink>
      </nav>

      <p v-if="p.erro" class="mt-4 rounded-lg bg-perigo-fundo p-3 text-[13px] text-perigo">Sem conexão com o backend: {{ p.erro }}</p>
    </aside>
    <main class="sem-barra min-h-0 flex-1 overflow-y-auto p-4">
      <p v-if="semLateral && p.erro" class="mb-4 rounded-lg bg-perigo-fundo p-3 text-[13px] text-perigo">Sem conexão com o backend: {{ p.erro }}</p>
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.item {
  display: flex;
  height: 44px;
  align-items: center;
  gap: 12px;
  border-radius: 8px;
  padding: 0 12px;
  font-size: 15px;
  font-weight: 500;
  white-space: nowrap;
  color: #545454;
  transition: background 0.2s;
}
.item:hover {
  background: #f6f6f6;
}
.item.ativo {
  background: #000;
  color: #fff;
}
.item svg {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
