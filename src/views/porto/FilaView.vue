<script setup lang="ts">
import FilaMapa from '../../components/FilaMapa.vue'
import { usePainel } from '../../stores/painel'
import { useSessao } from '../../stores/sessao'

defineProps<{ soDoTerminal?: boolean }>()
const p = usePainel()
const sessao = useSessao()
</script>

<template>
  <div class="h-full min-h-[640px]">
    <FilaMapa v-if="!soDoTerminal" titulo="Fila completa" />
    <FilaMapa v-else-if="p.terminalId" :key="p.terminalId" :terminal-id="p.terminalId" :titulo="`Fila · ${p.terminal?.nome ?? 'terminal'}`">
      <!-- Página Terminal: o seletor fica no lugar do nome (o admin escolhe; o usuário do terminal vê o dele) -->
      <template #titulo>
        <label v-if="sessao.usuario?.perfil === 'admin'" class="flex flex-col gap-1.5">
          <span class="rotulo">Terminal</span>
          <select v-model="p.terminalId" class="campo text-[16px] font-medium">
            <option v-for="t in p.painel?.terminais ?? []" :key="t.id" :value="t.id">{{ t.nome }}</option>
          </select>
        </label>
        <template v-else>
          <p class="rotulo">Terminal</p>
          <h2 class="text-[20px] leading-tight font-bold">{{ p.terminal?.nome }}</h2>
        </template>
      </template>
    </FilaMapa>
  </div>
</template>
