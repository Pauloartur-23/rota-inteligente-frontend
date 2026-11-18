<script setup lang="ts">
// Galeria "Como funciona" no estilo do Media Card Gallery da apple.com (iphone-16-pro / apple-homeview):
// trilho horizontal com snap, texto em dois tons no topo de cada card (preto #1d1d1f + cinza #6e6e73) e a barra
// flutuante de vidro embaixo (pontos que viram pílula com progresso + botão de play/pause/replay).
import gsap from 'gsap'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { aoAparecer, semMovimento } from '../animacoes'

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

// Animação interna de cada card (mesma linguagem geométrica limpa de CardPerfil.vue)
function animarSlide(i: number) {
  if (semMovimento() || !ctx) return
  ctx.add(() => {
    const raizSlide = slides.value[i]
    if (!raizSlide) return
    const itens = raizSlide.querySelectorAll('[data-passo-item]')
    const barras = raizSlide.querySelectorAll('[data-passo-barra]')
    gsap.killTweensOf(itens)
    gsap.killTweensOf(barras)
    gsap.fromTo(
      itens,
      { y: 18, autoAlpha: 0 },
      { y: 0, autoAlpha: 1, duration: 0.65, ease: 'expo.out', stagger: 0.08, overwrite: true },
    )
    if (barras.length) {
      gsap.fromTo(
        barras,
        { scaleX: 0, transformOrigin: 'left center' },
        { scaleX: 1, duration: 0.9, ease: 'expo.out', stagger: 0.08, delay: 0.15, overwrite: true },
      )
    }
  })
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

        <!-- Palco visual minimalista de cada passo (ou slot para <video> futuro) -->
        <div class="relative mt-6 flex flex-1 items-center justify-center overflow-hidden rounded-[20px] bg-[#f5f5f7] p-6">
          <!-- Passo 1: Capacidade real do terminal -->
          <div v-if="i === 0" class="grid w-full max-w-[480px] grid-cols-3 gap-3.5">
            <div data-passo-item class="rounded-2xl bg-white p-4 text-left shadow-[0_4px_14px_rgb(0_0_0/0.04)]">
              <p class="text-[12px] font-medium text-[#86868b]">Descarga</p>
              <p class="num mt-2 text-[28px] leading-none font-bold text-[#1d1d1f]">10<span class="text-[15px] font-medium text-[#86868b]">/h</span></p>
              <span class="mt-3 block h-1.5 w-full overflow-hidden rounded-full bg-[#eeeeee]">
                <span data-passo-barra class="block h-full w-[80%] rounded-full bg-[#05944f]" />
              </span>
            </div>
            <div data-passo-item class="rounded-2xl bg-white p-4 text-left shadow-[0_4px_14px_rgb(0_0_0/0.04)]">
              <p class="text-[12px] font-medium text-[#86868b]">Pátio</p>
              <p class="num mt-2 text-[28px] leading-none font-bold text-[#1d1d1f]">40<span class="text-[15px] font-medium text-[#86868b]"> vagas</span></p>
              <span class="mt-3 block h-1.5 w-full overflow-hidden rounded-full bg-[#eeeeee]">
                <span data-passo-barra class="block h-full w-[65%] rounded-full bg-[#276ef1]" />
              </span>
            </div>
            <div data-passo-item class="rounded-2xl bg-white p-4 text-left shadow-[0_4px_14px_rgb(0_0_0/0.04)]">
              <p class="text-[12px] font-medium text-[#86868b]">Status</p>
              <div class="mt-2.5 flex items-center gap-2">
                <span class="size-2.5 rounded-full bg-[#05944f]" />
                <span class="text-[15px] font-semibold text-[#1d1d1f]">Operando</span>
              </div>
              <span class="mt-3.5 block h-1.5 w-[55%] rounded-full bg-[#e5e7eb]" />
            </div>
          </div>

          <!-- Passo 2: Divisão proporcional de cotas -->
          <div v-else-if="i === 1" class="flex w-full max-w-[460px] flex-col gap-3 rounded-2xl bg-white p-5 shadow-[0_4px_14px_rgb(0_0_0/0.04)]">
            <div class="flex items-center justify-between pb-1">
              <span class="text-[13px] font-semibold text-[#1d1d1f]">Saldo por empresa no navio</span>
              <span class="rounded-full bg-[#f5f5f7] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#6e6e73]">ceil(t / 37)</span>
            </div>
            <div
              v-for="b in [
                { n: 'Empresa A', w: '84%', c: '#276ef1', q: '32 cotas' },
                { n: 'Empresa B', w: '62%', c: '#276ef1', q: '24 cotas' },
                { n: 'Empresa C', w: '44%', c: '#05944f', q: '16 cotas' },
                { n: 'Empresa D', w: '26%', c: '#86868b', q: '8 cotas' },
              ]"
              :key="b.n"
              data-passo-item
              class="flex items-center gap-3"
            >
              <span class="w-20 shrink-0 text-left text-[13px] font-medium text-[#1d1d1f]">{{ b.n }}</span>
              <span class="h-2.5 flex-1 overflow-hidden rounded-full bg-[#f0f0f2]">
                <span data-passo-barra class="block h-full rounded-full" :style="{ width: b.w, background: b.c }" />
              </span>
              <span class="num w-14 text-right font-mono text-[12px] text-[#6e6e73]">{{ b.q }}</span>
            </div>
          </div>

          <!-- Passo 3: Hora certa de sair (Mapa + Saia às 08:36) -->
          <div v-else-if="i === 2" class="relative flex h-full w-full max-w-[500px] items-center justify-between gap-4">
            <div data-passo-item class="relative h-full flex-1 overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#eceff4_0%,#eceff4_58%,#a8d3f7_58%)]">
              <span class="absolute top-[-20%] left-[46%] h-[140%] w-3.5 rotate-[18deg] rounded-full bg-[#276ef1]/85" />
              <span class="absolute top-[42%] left-[51%] size-5 rounded-full border-4 border-white bg-[#ff6937] shadow-md" />
              <span class="absolute bottom-3 left-3 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1d1d1f] shadow-xs">BR-280 · 57 min</span>
            </div>
            <div data-passo-item class="flex w-[190px] shrink-0 flex-col items-center justify-center rounded-2xl bg-white p-5 text-center shadow-[0_4px_14px_rgb(0_0_0/0.04)]">
              <span class="text-[11px] font-medium text-[#86868b]">Partida − 15 min</span>
              <p class="num mt-1 text-[28px] leading-tight font-bold text-[#1d1d1f]">08:36</p>
              <span class="mt-2 rounded-full bg-[#e6f2ed] px-2.5 py-0.5 text-[11px] font-semibold text-[#05944f]">Liberado</span>
            </div>
          </div>

          <!-- Passo 4: Imprevistos / Chuva recalcula na hora -->
          <div v-else class="flex w-full max-w-[460px] items-center justify-between gap-3">
            <div data-passo-item class="flex-1 rounded-2xl bg-white p-4 text-left shadow-[0_4px_14px_rgb(0_0_0/0.04)]">
              <div class="flex items-center justify-between">
                <span class="text-[13px] font-semibold text-[#1d1d1f]">Pausa por chuva</span>
                <span class="relative block h-6 w-11 rounded-full bg-[#111]">
                  <span class="absolute top-0.5 right-0.5 size-5 rounded-full bg-white" />
                </span>
              </div>
              <p class="mt-3 text-[12px] text-[#86868b]">Capacidade vai a zero durante a chuva no berço.</p>
            </div>
            <svg data-passo-item class="size-5 shrink-0 text-[#86868b]" viewBox="0 0 20 20" fill="none">
              <path d="M4 10h12m-4-4 4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <div data-passo-item class="flex-1 rounded-2xl bg-white p-4 text-left shadow-[0_4px_14px_rgb(0_0_0/0.04)]">
              <span class="text-[11px] font-medium text-[#86868b]">Na origem</span>
              <p class="num mt-1 text-[20px] font-bold text-[#1d1d1f]">Nova saída: 09:36</p>
              <p class="mt-1 text-[12px] text-[#05944f] font-medium">Avisado antes de sair</p>
            </div>
          </div>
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
        <svg v-if="fim" class="size-4" viewBox="0 0 20 20" fill="none">
          <path d="M4 10a6 6 0 1 0 1.8-4.3L4 7.5M4 3.5v4h4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <!-- Pause -->
        <svg v-else-if="rodando" class="size-4" viewBox="0 0 20 20" fill="currentColor">
          <rect x="5" y="4" width="3.2" height="12" rx="1" />
          <rect x="11.8" y="4" width="3.2" height="12" rx="1" />
        </svg>
        <!-- Play -->
        <svg v-else class="size-4 translate-x-[1px]" viewBox="0 0 20 20" fill="currentColor">
          <path d="M6 4.5v11l9.5-5.5L6 4.5z" />
        </svg>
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
