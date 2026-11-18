<script setup lang="ts">
// "Uma interface para cada um" no desktop: uma página por perfil, cada uma com o próprio formato de painel
// (leque, grade, linha, destaque: os mesmos das composições Interface do Remotion) e cards que explicam só aquele perfil.
// O painel cinza e os cards já aparecem prontos; ao mudar de aba os novos entram com a cortina ("máscara").
// Palco de 1100×425 px, encolhido com CSS zoom para a largura.
import { computed, ref } from 'vue'
import { useEscala, useRevelaPerfil } from '../animacoes'
import { LAYOUTS, ORDEM_ENTRADA, PAINEIS, type Layout, type PerfilId } from '../conteudo'
import CardPerfil from './CardPerfil.vue'

const props = defineProps<{ perfil: PerfilId }>()

const W = 1100
const H = 425
const moldura = ref<HTMLElement>()
const k = useEscala(moldura, W)

const atual = useRevelaPerfil(moldura, () => props.perfil)
const painel = computed(() => PAINEIS[atual.value])
const layout = computed((): Layout => LAYOUTS[painel.value.layout])
</script>

<template>
  <div ref="moldura" class="relative mx-auto w-full max-w-[1100px]" :style="{ aspectRatio: `${W} / ${H}` }">
    <div class="absolute top-0 left-0" :style="{ width: `${W}px`, height: `${H}px`, zoom: k }">
      <!-- O painel de fundo: sempre visível; só o arredondamento muda com o formato -->
      <div class="painel absolute inset-0" :style="{ borderRadius: `${layout.r}px` }" />

      <div
        v-for="(r, i) in layout.slots"
        :key="`${atual}-${i}`"
        class="card-pos absolute"
        :style="{
          left: `${r.x}px`,
          top: `${r.y}px`,
          width: `${r.w}px`,
          height: `${r.h}px`,
          zIndex: i === 1 ? 0 : 1,
          transform: r.tilt ? `perspective(1000px) rotateY(${r.tilt}deg)` : undefined,
        }"
      >
        <CardPerfil :card="painel.cards[i]" :video="`${atual}-${i}`" :data-anim="ORDEM_ENTRADA.indexOf(i)" />
        <span :data-pilula="ORDEM_ENTRADA.indexOf(i)" class="pilula-perfil">{{ painel.cards[i].rotulo }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.painel {
  background: #f3f4f6;
  box-shadow: 0 15px 25px rgb(0 0 0 / 0.06);
  transition: border-radius 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}
.card-pos {
  filter: drop-shadow(0 9px 15px rgb(0 0 0 / 0.12));
}
</style>
