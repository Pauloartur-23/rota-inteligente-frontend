<script setup lang="ts">
// Seção escura "#problema" no estilo das seções pretas da apple.com:
// fundo #000, texto em dois tons (#f5f5f7 + #86868b), palco escuro #141416 com seletor deslizante que move os caminhões
// via GSAP (da fila travada na BR-280 para a espera na origem) e contadores numéricos acionados ao aparecer na tela.
import gsap from 'gsap'
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { aoAparecer, semMovimento } from '../animacoes'

const modo = ref<'fila' | 'cotas'>('fila')

// Pontos na curva da BR-280 (coordenadas no SVG 920×340):
// Em 'fila': todos acumulados perto do trevo/porto (x entre 510 e 665).
// Em 'cotas': metade aguarda nos pátios de origem (x ~ 110–180) e só 3 trafegam espaçados na rodovia.
const POSICOES = {
  fila: [
    { x: 515, y: 196, cor: '#e11900' },
    { x: 540, y: 191, cor: '#e11900' },
    { x: 565, y: 186, cor: '#e11900' },
    { x: 590, y: 181, cor: '#e11900' },
    { x: 615, y: 176, cor: '#e11900' },
    { x: 640, y: 171, cor: '#e11900' },
    { x: 665, y: 166, cor: '#e11900' },
  ],
  cotas: [
    { x: 118, y: 248, cor: '#86868b' },
    { x: 142, y: 248, cor: '#86868b' },
    { x: 166, y: 248, cor: '#86868b' },
    { x: 190, y: 248, cor: '#276ef1' },
    { x: 345, y: 226, cor: '#276ef1' },
    { x: 505, y: 198, cor: '#276ef1' },
    { x: 655, y: 168, cor: '#05944f' },
  ],
}

const pontos = reactive(POSICOES.fila.map((p) => ({ ...p })))
const numeros = reactive({ caminhoes: 0, acesso: 0, dias: 0 })

const raiz = ref<HTMLElement>()
const refNumeros = ref<HTMLElement>()
let pararIO: (() => void) | undefined

watch(modo, (novo) => {
  const alvo = POSICOES[novo]
  pontos.forEach((p, i) => {
    gsap.to(p, {
      x: alvo[i].x,
      y: alvo[i].y,
      cor: alvo[i].cor,
      duration: semMovimento() ? 0 : 0.75,
      ease: 'expo.out',
      delay: semMovimento() ? 0 : i * 0.03,
    })
  })
})

onMounted(() => {
  if (!refNumeros.value) return
  if (semMovimento()) {
    numeros.caminhoes = 1100
    numeros.acesso = 1
    numeros.dias = 12
    return
  }
  pararIO = aoAparecer(
    refNumeros.value,
    () => {
      gsap.to(numeros, { caminhoes: 1100, duration: 1.4, ease: 'power3.out' })
      gsap.to(numeros, { acesso: 1, duration: 0.8, ease: 'power2.out' })
      gsap.to(numeros, { dias: 12, duration: 1.2, ease: 'power3.out' })
    },
    0.35,
  )
})

onBeforeUnmount(() => pararIO?.())
</script>

<template>
  <section id="problema" ref="raiz" class="scroll-mt-11 bg-black px-4 py-24 text-[#f5f5f7] md:py-32">
    <div class="mx-auto max-w-[980px]">
      <!-- Cabeçalho em dois tons da Apple -->
      <p class="revela text-[17px] font-semibold text-[#86868b] md:text-[21px]">O problema</p>
      <h2 class="revela mt-2 max-w-[780px] text-[40px] leading-[1.06] font-display font-semibold tracking-[-0.015em] md:text-[64px]">
        A fila aparece na estrada, mas nasce no porto.
      </h2>
      <p class="revela mt-6 max-w-[720px] text-[21px] leading-[1.38] font-semibold tracking-[-0.012em] text-[#86868b] md:text-[28px]">
        O caminhão sai da origem sem saber se o terminal pode recebê-lo.
        <span class="text-[#f5f5f7]">Quando chove ou o navio atrasa, quem já está na estrada fica parado na BR-280.</span>
      </p>

      <!-- Palco interativo minimalista (Comparativo de fluxo na BR-280) -->
      <div class="revela mt-14 overflow-hidden rounded-[28px] bg-[#141416] p-6 md:p-10">
        <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p class="text-[19px] font-semibold text-[#f5f5f7]">
              {{ modo === 'fila' ? 'Chegada desordenada na BR-280' : 'Saída escalonada pela capacidade real' }}
            </p>
            <p class="mt-1 text-[15px] text-[#86868b]">
              {{
                modo === 'fila'
                  ? 'Chuva paralisa o granel e acumula caminhões no trevo BR-280 / SC-415.'
                  : 'Quem ainda não tem vaga aguarda no pátio de origem e sai na hora certa.'
              }}
            </p>
          </div>

          <!-- Seletor deslizante escuro (estilo Apple) -->
          <div class="relative inline-grid shrink-0 grid-cols-2 rounded-full bg-[#242428] p-1 text-[13px] font-medium">
            <span
              class="pointer-events-none absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-full bg-[#f5f5f7] transition-transform duration-400 ease-[cubic-bezier(0.22,1,0.36,1)]"
              :class="modo === 'cotas' ? 'translate-x-full' : 'translate-x-0'"
            />
            <button
              type="button"
              class="relative z-10 rounded-full px-4 py-1.5 transition-colors cursor-pointer"
              :class="modo === 'fila' ? 'text-black' : 'text-[#86868b] hover:text-white'"
              @click="modo = 'fila'"
            >
              Sem sistema
            </button>
            <button
              type="button"
              class="relative z-10 rounded-full px-4 py-1.5 transition-colors cursor-pointer"
              :class="modo === 'cotas' ? 'text-black' : 'text-[#86868b] hover:text-white'"
              @click="modo = 'cotas'"
            >
              Com cotas
            </button>
          </div>
        </div>

        <!-- Diagrama geométrico da rota Origem -> BR-280 -> Porto -->
        <div class="mt-8 overflow-hidden rounded-[20px] bg-[#0c0c0e]">
          <svg viewBox="0 0 920 300" class="block h-[220px] w-full md:h-[280px]">
            <!-- Baía / Oceano à direita -->
            <path d="M720 0 L920 0 L920 300 L680 300 Q715 180 700 90 Z" fill="#132033" />

            <!-- Pátio de origem à esquerda -->
            <rect x="86" y="218" width="132" height="58" rx="14" fill="#18181c" stroke="#2c2c32" stroke-width="1.5" />
            <text x="152" y="206" text-anchor="middle" fill="#86868b" font-size="12" font-weight="500">Origem (Joinville)</text>

            <!-- Traçado da BR-280 -->
            <path d="M218 248 C350 238, 480 204, 695 160" stroke="#242429" stroke-width="16" stroke-linecap="round" fill="none" />
            <path
              d="M218 248 C350 238, 480 204, 695 160"
              :stroke="modo === 'fila' ? '#e11900' : '#276ef1'"
              stroke-width="4"
              stroke-linecap="round"
              fill="none"
              class="transition-colors duration-500"
            />

            <!-- Rótulo da rodovia -->
            <rect x="372" y="164" width="66" height="24" rx="12" fill="#1d1d22" />
            <text x="405" y="180" text-anchor="middle" fill="#f5f5f7" font-size="11" font-weight="600">BR-280</text>

            <!-- Terminal Portuário -->
            <circle cx="695" cy="160" r="10" :fill="modo === 'fila' ? '#e11900' : '#05944f'" class="transition-colors duration-500" />
            <text x="695" y="132" text-anchor="middle" fill="#f5f5f7" font-size="12" font-weight="600">Porto SFS</text>

            <!-- Caminhões (círculos limpos interpolados pelo GSAP) -->
            <g v-for="(p, idx) in pontos" :key="idx" :transform="`translate(${p.x}, ${p.y})`">
              <circle cx="0" cy="0" r="7.5" :fill="p.cor" stroke="#0c0c0e" stroke-width="2.5" />
            </g>
          </svg>
        </div>
      </div>

      <!-- 3 Métricas com linha divisória fina (padrão Apple) -->
      <div ref="refNumeros" class="mt-16 grid gap-10 border-t border-white/15 pt-12 md:grid-cols-3">
        <div class="revela">
          <p class="num text-[52px] leading-none font-display font-semibold tracking-[-0.02em] text-[#f5f5f7] md:text-[64px]">
            ~{{ Math.round(numeros.caminhoes).toLocaleString('pt-BR') }}
          </p>
          <p class="mt-3 text-[17px] leading-relaxed text-[#86868b]">
            caminhões por dia chegam ao porto, que poderia receber cerca de <span class="text-[#f5f5f7]">1.500</span>.
          </p>
        </div>
        <div class="revela">
          <p class="num text-[52px] leading-none font-display font-semibold tracking-[-0.02em] text-[#f5f5f7] md:text-[64px]">
            {{ Math.round(numeros.acesso) }} acesso
          </p>
          <p class="mt-3 text-[17px] leading-relaxed text-[#86868b]">
            A <span class="text-[#f5f5f7]">BR-280</span> é a única ligação rodoviária ao porto, ainda em pista simples.
          </p>
        </div>
        <div class="revela">
          <p class="num text-[52px] leading-none font-display font-semibold tracking-[-0.02em] text-[#f5f5f7] md:text-[64px]">
            {{ Math.round(numeros.dias) }} dias
          </p>
          <p class="mt-3 text-[17px] leading-relaxed text-[#86868b]">
            de espera média dos navios de fertilizante na baía, chegando a <span class="text-[#f5f5f7]">17 dias</span>.
          </p>
        </div>
      </div>
    </div>
  </section>
</template>
