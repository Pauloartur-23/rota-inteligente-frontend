<script setup lang="ts">
// "Uma interface para cada um" no celular: o painel inteiro encolhido ficaria ilegível, então cada perfil vira uma
// galeria com rolagem lateral e encaixe (como as galerias da apple.com no celular), com os mesmos cards do desktop,
// o principal primeiro. Os cards já aparecem prontos; na troca de aba entram com a mesma cortina.
import { computed, ref } from 'vue'
import { useRevelaPerfil } from '../animacoes'
import { ORDEM_ENTRADA, PAINEIS, type PerfilId } from '../conteudo'
import CardPerfil from './CardPerfil.vue'

const props = defineProps<{ perfil: PerfilId }>()

const moldura = ref<HTMLElement>()
const trilho = ref<HTMLElement>()

// Ao trocar de perfil, a galeria volta para o primeiro card.
const atual = useRevelaPerfil(moldura, () => props.perfil, () => trilho.value?.scrollTo({ left: 0 }))
const cards = computed(() => ORDEM_ENTRADA.map((slot) => ({ ...PAINEIS[atual.value].cards[slot], video: `${atual.value}-${slot}` })))
</script>

<template>
  <div ref="moldura" class="rounded-[28px] bg-[#f3f4f6] py-6">
    <div ref="trilho" class="trilho flex snap-x snap-mandatory gap-3 overflow-x-auto px-[9%] pt-6 pb-4">
      <div v-for="(c, n) in cards" :key="`${atual}-${n}`" class="relative h-[340px] w-[82%] shrink-0 snap-center">
        <CardPerfil :card="c" :video="c.video" :data-anim="n" class="sombra-card" />
        <span :data-pilula="n" class="pilula-perfil">{{ c.rotulo }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.trilho {
  scrollbar-width: none;
}
.trilho::-webkit-scrollbar {
  display: none;
}
.sombra-card {
  box-shadow: 0 9px 20px rgb(0 0 0 / 0.08);
}
</style>
