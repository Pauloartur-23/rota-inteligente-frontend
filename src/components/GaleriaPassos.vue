<script setup lang="ts">
// Galeria "Como funciona" no estilo do Media Card Gallery da apple.com (iphone-16-pro / apple-homeview):
// trilho horizontal com snap, texto em dois tons no topo de cada card (preto #1d1d1f + cinza #6e6e73) e a barra
// flutuante de vidro embaixo (pontos que viram pílula com progresso + botão de play/pause/replay).
import gsap from 'gsap'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { aoAparecer, semMovimento } from '../animacoes'
import VideoLoop from './VideoLoop.vue'
import Icone from './Icone.vue'

const PASSOS = [
  {
    destaque: 'O terminal informa a capacidade real.',
    texto: 'Caminhões por hora, vagas no pátio e navio programado definem o limite do período.',
  },
  {
    destaque: 'As cotas seguem o que falta trazer.',
    texto: 'Divisão proporcional ao saldo de cada empresa no navio, não por ordem de cadastro.',
  },
  {
    destaque: 'Cada caminhão recebe a hora certa de sair.',
    texto: 'Janelas de 1 hora e partida calculada pela rota real na BR-280, com trânsito.',
  },
  {
    destaque: 'Choveu? Tudo é recalculado na hora.',
    texto: 'O terminal pausa e quem ainda está na origem recebe o novo horário imediatamente.',
  },
]

const DURACAO = 4.8 // segundos por slide quando em reprodução automática
const ativo = ref(0)
const rodando = ref(false)
const fim = ref(false)
const progresso = ref(0)

const secao = ref<HTMLElement>()
const trilho = ref<HTMLElement>()
const slides = ref<HTMLElement[]>([])

let tweenProg: gsap.core.Tween | null = null
let ctx: gsap.Context | null = null
let pararIO: (() => void) | undefined
let ignorarScroll = false

function irPara(i: number, rolar = true) {
  ativo.value = i
  fim.value = false
  if (rolar && trilho.value && slides.value[i]) {
    ignorarScroll = true
    const el = slides.value[i]
    const left = el.offsetLeft - (trilho.value.clientWidth - el.clientWidth) / 2
    trilho.value.scrollTo({ left, behavior: semMovimento() ? 'auto' : 'smooth' })
    window.setTimeout(() => (ignorarScroll = false), 520)
  }
  animarSlide(i)
  if (rodando.value) iniciarTimer()
  else {
    tweenProg?.kill()
    progresso.value = 0
  }
}

function iniciarTimer() {
  tweenProg?.kill()
  progresso.value = 0
  if (semMovimento()) return
  tweenProg = gsap.to(progresso, {
    value: 1,
    duration: DURACAO,
    ease: 'none',
    onComplete: () => {
      if (ativo.value < PASSOS.length - 1) {
        irPara(ativo.value + 1)
      } else {
        rodando.value = false
        fim.value = true
      }
    },
  })
}

function alternarPlay() {
  if (fim.value) {
    rodando.value = true
    irPara(0)
    return
  }
  rodando.value = !rodando.value
  if (rodando.value) iniciarTimer()
  else tweenProg?.paused(true)
}

function aoRolarTrilho() {
  if (ignorarScroll || !trilho.value) return
  const centro = trilho.value.scrollLeft + trilho.value.clientWidth / 2
  let melhor = 0
  let menor = Infinity
  slides.value.forEach((el, i) => {
    const c = el.offsetLeft + el.clientWidth / 2
    const d = Math.abs(c - centro)
    if (d < menor) {
      menor = d
      melhor = i
    }
  })
  if (melhor !== ativo.value) {
    ativo.value = melhor
    animarSlide(melhor)
    if (rodando.value) iniciarTimer()
  }
}

// Ao ativar um slide, o vídeo dele recomeça do começo (cada vídeo conta o passo do início ao fim)
function animarSlide(i: number) {
  const v = slides.value[i]?.querySelector('video')
  if (!v || semMovimento()) return
  v.currentTime = 0
  v.play().catch(() => {})
}

watch(rodando, (v) => {
  if (!v) tweenProg?.pause()
})

onMounted(() => {
  if (!secao.value) return
  ctx = gsap.context(() => {}, secao.value)
  pararIO = aoAparecer(
    secao.value,
    () => {
      animarSlide(0)
      if (!semMovimento()) {
        rodando.value = true
        iniciarTimer()
      }
    },
    0.35,
  )
})

onBeforeUnmount(() => {
  pararIO?.()
  tweenProg?.kill()
  ctx?.revert()
})
</script>

<template>
  <div ref="secao" class="relative">
    <!-- Trilho horizontal com snap (estilo Apple Highlights) -->
    <div
      ref="trilho"
      class="trilho flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-4 md:gap-7 md:px-[max(1rem,calc((100vw-980px)/2))]"
      @scroll.passive="aoRolarTrilho"
    >
      <article
        v-for="(p, i) in PASSOS"
        :key="p.destaque"
        :ref="(el) => el && (slides[i] = el as HTMLElement)"
        class="relative flex h-[440px] w-[86vw] max-w-[740px] shrink-0 snap-center flex-col justify-between overflow-hidden rounded-[28px] bg-white p-7 md:h-[480px] md:p-10"
        @click="irPara(i)"
      >
        <!-- Legenda em dois tons da Apple -->
        <p class="max-w-[540px] text-left text-[19px] leading-[1.28] font-semibold tracking-[-0.012em] text-[#86868b] md:text-[24px]">
          <span class="text-[#1d1d1f]">{{ p.destaque }}</span>
          {{ ' ' + p.texto }}
        </p>

        <!-- Vídeo de cada passo (public/videos/passo-N.mp4, feito no Remotion) -->
        <div class="relative mt-6 flex-1 overflow-hidden rounded-[20px] bg-[#f5f5f7]">
          <VideoLoop :nome="`passo-${i + 1}`" :loop="false" />
        </div>
      </article>
    </div>

    <!-- Controle flutuante da Apple: pílula de pontos + botão de play/pause/replay -->
    <div class="mt-7 flex items-center justify-center gap-3">
      <div class=" flex h-11 items-center gap-2.5 rounded-full bg-[#e8e8ed]/85 px-5 backdrop-blur-md" role="tablist" aria-label="Passos">
        <button
          v-for="(p, i) in PASSOS"
          :key="p.destaque"
          type="button"
          role="tab"
          :aria-selected="ativo === i"
          :aria-label="`Passo ${i + 1}`"
          class="relative h-2 overflow-hidden rounded-full bg-black/22 transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer hover:bg-black/40"
          :class="ativo === i ? 'w-11' : 'w-2'"
          @click="irPara(i)"
        >
          <span
            v-if="ativo === i"
            class="absolute inset-y-0 left-0 rounded-full bg-[#1d1d1f]"
            :style="{ width: `${rodando ? progresso * 100 : 100}%` }"
          />
        </button>
      </div>

      <button
        type="button"
        class="grid size-11 place-items-center rounded-full bg-[#e8e8ed]/85 text-[#1d1d1f] backdrop-blur-md transition-colors cursor-pointer hover:bg-[#dcdce2]"
        :aria-label="fim ? 'Repetir' : rodando ? 'Pausar' : 'Reproduzir'"
        @click="alternarPlay"
      >
        <!-- Replay -->
        <Icone :nome="fim ? 'refresh' : rodando ? 'pause' : 'play'" class="text-[16px]" :class="!fim && !rodando && 'translate-x-[1px]'" />
      </button>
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
</style>
