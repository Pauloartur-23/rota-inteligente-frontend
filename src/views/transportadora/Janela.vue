<script setup lang="ts">
import Icone from '../../components/Icone.vue'
import { nextTick, ref, watch } from 'vue'

// Janela modal do padrão (cadastros, edição, detalhes). Abre com v-model; Esc, ✕ ou clique fora fecham.
const aberto = defineModel<boolean>({ required: true })
defineProps<{ titulo: string; sub?: string }>()
const el = ref<HTMLDialogElement>()

watch(
  aberto,
  async (v) => {
    await nextTick()
    if (v && !el.value?.open) el.value?.showModal()
    if (!v && el.value?.open) el.value.close()
  },
  { immediate: true },
)
// clique no fundo escuro (fora da caixa) fecha
const fora = (e: MouseEvent) => e.target === el.value && (aberto.value = false)
</script>

<template>
  <dialog ref="el" class="tp-dialogo" :aria-label="titulo" @close="aberto = false" @click="fora">
    <div v-if="aberto" class="corpo">
      <header class="topo">
        <div>
          <h2>{{ titulo }}</h2>
          <p v-if="sub" class="tp-nota">{{ sub }}</p>
        </div>
        <button type="button" class="tp-botao tp-botao-icone peq" aria-label="Fechar" @click="aberto = false"><Icone nome="cross-small" class="text-[18px]" /></button>
      </header>
      <slot />
    </div>
  </dialog>
</template>

<style scoped>
.topo {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.topo h2 {
  margin: 0 0 2px;
  font-size: 20px;
}
</style>
