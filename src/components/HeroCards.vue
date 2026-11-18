<script setup lang="ts">
// Hero no jeito do vídeo da apple.com/apple-homeview (medido com o reanimate, ver rota-inteligente-video/.reanimate/hero/spec.md):
// 1 card de perfil gira até ficar de frente; no fim da virada os outros 4 saem de trás em leque enquanto a "câmera" afasta.
// Mesmo desenho e tempos da composição Hero do Remotion, em 1× (palco de 1260×470 px, escalado para a largura).
import gsap from 'gsap'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { aoAparecer, molaSuave, semMovimento, useEscala } from '../animacoes'
import { HERO_CARDS } from '../conteudo'

const CARDS = HERO_CARDS

// Posição final do leque (offset do centro). Os das pontas ficam com a borda de fora mais longe.
const LEQUE = [
  { x: -435, y: 15, escala: 0.62, giro: 34 },
  { x: -260, y: 6, escala: 0.84, giro: 24 },
  { x: 0, y: 0, escala: 1, giro: 0 },
  { x: 260, y: 6, escala: 0.84, giro: -24 },
  { x: 435, y: 15, escala: 0.62, giro: -34 },
]
const CAMADA = [1, 2, 3, 2, 1] // central por cima

const W = 1260
const H = 470
const CX = W / 2
const CW = 280
const CH = 260
const CY = 180 // centro vertical do card central

// Tempos em segundos (frames do Remotion / 30).
const VIRA_EM = 0.2
const VIRA_DUR = 1.6
const ABRE_EM = [0.97, 0.8, 0, 0.8, 0.97]
const ABRE_DUR = 1.6

const moldura = ref<HTMLElement>()
const k = useEscala(moldura, W)

let ctx: gsap.Context | null = null
let parar: (() => void) | undefined
onMounted(() => {
  ctx = gsap.context(() => {
    const slot = (i: number) => `[data-slot="${i}"]`
    const card = (i: number) => `[data-card="${i}"]`
    LEQUE.forEach((f, i) => {
      gsap.set(slot(i), { x: f.x, y: f.y, scale: f.escala })
      gsap.set(card(i), { rotationY: f.giro, transformPerspective: 900 })
    })
    if (semMovimento()) return

    // Estado inicial: só o central, de perfil e inclinado, com a câmera mais perto.
    gsap.set('[data-camera]', { scale: 1.3, transformOrigin: `${CX}px ${CY - CH / 2}px` })
    gsap.set(card(2), { rotationY: -80, rotationX: 10 })
    LEQUE.forEach((f, i) => {
      if (i === 2) return
      gsap.set(slot(i), { x: 0, y: 0, scale: 0.9 * f.escala, opacity: 0 })
      gsap.set(card(i), { rotationY: 0 })
    })

    const tl = gsap.timeline({ paused: true })
    tl.to(card(2), { rotationY: 0, rotationX: 0, duration: VIRA_DUR, ease: molaSuave }, VIRA_EM)
    tl.to('[data-camera]', { scale: 1, duration: 1.9, ease: 'power3.out' }, 0.8)
    LEQUE.forEach((f, i) => {
      if (i === 2) return
      const t = ABRE_EM[i]
      tl.to(slot(i), { x: f.x, y: f.y, scale: f.escala, duration: ABRE_DUR, ease: 'expo.out' }, t)
      tl.to(slot(i), { opacity: 1, duration: 0.2, ease: 'none' }, t)
      tl.to(card(i), { rotationY: f.giro, duration: ABRE_DUR, ease: 'expo.out' }, t)
    })

    // Toca uma vez quando aparece (no topo da página, logo ao carregar).
    if (moldura.value) parar = aoAparecer(moldura.value, () => void tl.delay(0.3).play(), 0.2)
  }, moldura.value)
})
onBeforeUnmount(() => {
  parar?.()
  ctx?.revert()
})
</script>

<template>
  <div ref="moldura" class="relative mx-auto w-full max-w-[1260px] overflow-x-clip" :style="{ aspectRatio: `${W} / ${H}` }" aria-hidden="true">
    <div class="absolute top-0 left-0" :style="{ width: `${W}px`, height: `${H}px`, zoom: k }">
      <div data-camera class="absolute inset-0">
        <div
          v-for="(c, i) in CARDS"
          :key="c.rotulo"
          :data-slot="i"
          class="absolute"
          :style="{ left: `${CX - CW / 2}px`, top: `${CY - CH / 2}px`, width: `${CW}px`, height: `${CH}px`, zIndex: CAMADA[i] }"
        >
          <div class="sombra" />
          <div :data-card="i" class="absolute inset-0 [transform-style:preserve-3d]">
            <div class="face" :style="{ background: `linear-gradient(160deg, ${c.tom} 0%, #f4f6f8 100%)` }">
              <span class="numero">{{ i + 1 }}</span>
              <span class="rotulo" :class="i === 2 ? 'top-3 left-1/2 -translate-x-1/2' : 'bottom-3 left-3'">{{ c.rotulo }}</span>
            </div>
            <!-- Espessura do card na vista de perfil (como a lateral do aparelho) -->
            <div v-if="i === 2" class="lateral" />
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
  border-radius: 24px;
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.06);
}
.numero {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 110px;
  font-weight: 700;
  color: rgb(0 0 0 / 0.05);
}
.rotulo {
  position: absolute;
  max-width: calc(100% - 24px);
  border-radius: 10px;
  background: #fff;
  padding: 7px 11px;
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
  color: #111;
  box-shadow: 0 4px 12px rgb(0 0 0 / 0.12);
}
.sombra {
  position: absolute;
  left: 5%;
  width: 90%;
  top: calc(100% + 14px);
  height: 20px;
  border-radius: 50%;
  background: rgb(0 0 0 / 0.22);
  filter: blur(11px);
}
.lateral {
  position: absolute;
  top: 12px;
  bottom: 12px;
  right: -4.5px;
  width: 9px;
  border-radius: 5px;
  background: linear-gradient(90deg, #c9ccd1, #f2f3f5, #b9bcc2);
  transform: rotateY(90deg);
}
</style>
