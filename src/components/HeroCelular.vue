<script setup lang="ts">
// Hero no celular, no jeito do vídeo mobile da apple.com/apple-homeview (small_2x.mp4, 3 s, gravado com o reanimate em
// rota-inteligente-video/.reanimate/hero-mobile): um card de perfil gira até ficar de frente, centralizado e chegando
// mais perto; depois desliza para a direita inclinando, e um segundo card sai de trás pela esquerda e termina na frente.
// Só 2 cards, num palco quase quadrado (420×300 px) que ocupa a largura toda.
import gsap from 'gsap'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { aoAparecer, molaSuave, semMovimento, useEscala } from '../animacoes'
import { HERO_CARDS } from '../conteudo'

const PRINCIPAL = 2 // "3. Rota com trânsito em tempo real"
const SEGUNDO = 3 // "4. Saia às 08:36 + QR Code"
const CARDS = [
  { i: PRINCIPAL, fim: { x: 70, y: -6, escala: 0.92, giro: -18 } },
  { i: SEGUNDO, fim: { x: -100, y: 22, escala: 0.8, giro: 22 } },
]

const W = 420
const H = 300
const CW = 230
const CH = 214
const CX = W / 2
const CY = 132

const moldura = ref<HTMLElement>()
const k = useEscala(moldura, W)

let ctx: gsap.Context | null = null
let parar: (() => void) | undefined
onMounted(() => {
  ctx = gsap.context(() => {
    const slot = (i: number) => `[data-slot="${i}"]`
    const card = (i: number) => `[data-card="${i}"]`
    for (const { i, fim } of CARDS) {
      gsap.set(slot(i), { x: fim.x, y: fim.y, scale: fim.escala, zIndex: i === SEGUNDO ? 3 : 2 })
      gsap.set(card(i), { rotationY: fim.giro, transformPerspective: 700 })
    }
    if (semMovimento()) return

    // Início: só o principal, de perfil, um pouco mais longe; o segundo escondido atrás dele.
    gsap.set(slot(PRINCIPAL), { x: 0, y: 0, scale: 0.88 })
    gsap.set(card(PRINCIPAL), { rotationY: -80, rotationX: 10 })
    gsap.set(slot(SEGUNDO), { x: 20, y: 0, scale: 0.6, opacity: 0, zIndex: 1 })
    gsap.set(card(SEGUNDO), { rotationY: 0 })

    const [p, s] = CARDS
    const tl = gsap.timeline({ paused: true })
    // 1) vira de frente e chega mais perto
    tl.to(card(PRINCIPAL), { rotationY: 0, rotationX: 0, duration: 1.1, ease: molaSuave }, 0.1)
    tl.to(slot(PRINCIPAL), { scale: 1, duration: 1.1, ease: molaSuave }, 0.1)
    // 2) desliza para a direita inclinando; o segundo sai de trás pela esquerda e passa para a frente
    tl.to(slot(PRINCIPAL), { x: p.fim.x, y: p.fim.y, scale: p.fim.escala, duration: 1, ease: 'expo.out' }, 1.35)
    tl.to(card(PRINCIPAL), { rotationY: p.fim.giro, duration: 1, ease: 'expo.out' }, 1.35)
    tl.to(slot(SEGUNDO), { x: s.fim.x, y: s.fim.y, scale: s.fim.escala, duration: 1, ease: 'expo.out' }, 1.4)
    tl.to(slot(SEGUNDO), { opacity: 1, duration: 0.2, ease: 'none' }, 1.4)
    tl.to(card(SEGUNDO), { rotationY: s.fim.giro, duration: 1, ease: 'expo.out' }, 1.4)
    tl.set(slot(SEGUNDO), { zIndex: 3 }, 1.7)

    if (moldura.value) parar = aoAparecer(moldura.value, () => void tl.delay(0.3).play(), 0.2)
  }, moldura.value)
})
onBeforeUnmount(() => {
  parar?.()
  ctx?.revert()
})
</script>

<template>
  <div ref="moldura" class="relative w-full overflow-hidden" :style="{ aspectRatio: `${W} / ${H}` }" aria-hidden="true">
    <div class="absolute top-0 left-0" :style="{ width: `${W}px`, height: `${H}px`, zoom: k }">
      <div
        v-for="{ i } in CARDS"
        :key="i"
        :data-slot="i"
        class="absolute"
        :style="{ left: `${CX - CW / 2}px`, top: `${CY - CH / 2}px`, width: `${CW}px`, height: `${CH}px` }"
      >
        <div class="sombra" />
        <div :data-card="i" class="absolute inset-0">
          <div class="face" :style="{ background: `linear-gradient(160deg, ${HERO_CARDS[i].tom} 0%, #f4f6f8 100%)` }">
            <span class="numero">{{ i + 1 }}</span>
            <span class="rotulo">{{ HERO_CARDS[i].rotulo }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.face {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 22px;
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.06);
}
.numero {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 96px;
  font-weight: 700;
  color: rgb(0 0 0 / 0.05);
}
.rotulo {
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 10px;
  border-radius: 10px;
  background: #fff;
  padding: 7px 10px;
  font-size: 15px;
  font-weight: 500;
  line-height: 1.25;
  color: #111;
  box-shadow: 0 4px 12px rgb(0 0 0 / 0.12);
}
.sombra {
  position: absolute;
  left: 8%;
  width: 84%;
  top: calc(100% + 12px);
  height: 18px;
  border-radius: 50%;
  background: rgb(0 0 0 / 0.22);
  filter: blur(10px);
}
</style>
