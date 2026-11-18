<script setup lang="ts">
// Início do site. Textos tirados do docs/PROMPT.md.
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { semMovimento, useMedia } from '../animacoes'
import Botao from '../components/Botao.vue'
import FooterSite from '../components/FooterSite.vue'
import GaleriaPassos from '../components/GaleriaPassos.vue'
import HeroCards from '../components/HeroCards.vue'
import HeroCelular from '../components/HeroCelular.vue'
import InterfaceCarrossel from '../components/InterfaceCarrossel.vue'
import InterfacePainel from '../components/InterfacePainel.vue'
import NavSite from '../components/NavSite.vue'
import type { PerfilId } from '../conteudo'

gsap.registerPlugin(ScrollTrigger)

// Uma aba por perfil, cada uma com a própria página de cards (formatos e cards em conteudo.ts). Ordem = a do print.
const PERFIS: { id: PerfilId; nome: string }[] = [
  { id: 'motorista', nome: 'Motorista' },
  { id: 'transportadora', nome: 'Transportadora' },
  { id: 'cliente', nome: 'Cliente' },
  { id: 'porto', nome: 'Porto' },
]

const DIFERENCIAIS = [
  { titulo: 'Neutro e multi-terminal', texto: 'Coordena todos os terminais de São Francisco do Sul, não um só.' },
  { titulo: 'Capacidade real, não ordem de chegada', texto: 'A cota segue o espaço no terminal e o saldo de carga de cada empresa.' },
  { titulo: 'Reage a imprevistos', texto: 'Chuva, neblina e navio atrasado recalculam as janelas em tempo real.' },
  { titulo: 'Rota com trânsito', texto: 'A hora de saída vem da rota real até o porto, considerando o trânsito previsto.' },
  { titulo: 'Transparente', texto: 'Painel público e a explicação de como cada cota foi calculada.' },
  { titulo: 'Exportação e importação', texto: 'Funciona para quem chega cheio e para quem chega vazio para buscar.' },
]

// Celular tem animações próprias (hero com 2 cards e uma galeria por perfil), como a apple.com no celular.
const celular = useMedia('(max-width: 767px)')
const perfil = ref(0) // começa sempre no Motorista

const aberto = ref(0) // "Por que funciona": item aberto do acordeão (-1 = todos fechados)

const raiz = ref<HTMLElement>()
let ctx: gsap.Context | null = null
onMounted(() => {
  if (semMovimento()) return
  ctx = gsap.context(() => {
    gsap.from('.hero-entra', { opacity: 0, y: 24, duration: 0.9, ease: 'power3.out', stagger: 0.08 })
    for (const el of gsap.utils.toArray<HTMLElement>('.revela')) {
      gsap.from(el, { opacity: 0, y: 32, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } })
    }
  }, raiz.value)
})
onBeforeUnmount(() => ctx?.revert())
</script>

<template>
  <div ref="raiz" class="min-h-full bg-white text-[#1d1d1f] tracking-[-0.022em]">
    <a href="#conteudo" class="sr-only z-50 rounded-full bg-black px-4 py-2 text-[15px] text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Pular para o conteúdo</a>
    <NavSite />

    <main id="conteudo" tabindex="-1" class="outline-none">
      <!-- Início -->
      <section id="inicio" class="scroll-mt-11 px-4 pt-16 pb-20 text-center md:pt-24">
        <h1 class="hero-entra mx-auto max-w-[880px] text-[44px] leading-[1.05] font-display font-semibold tracking-[-0.015em] md:text-[72px]">
          O caminhão não espera na estrada.
        </h1>
        <div class="hero-entra mt-8 flex items-center justify-center gap-6">
          <Botao to="/mapa" texto="Ver o mapa ao vivo" />
          <a href="#como-funciona" class="text-[17px] text-[#0066cc] hover:underline">Como funciona ›</a>
        </div>
        <HeroCelular v-if="celular" class="-mx-4 mt-8 w-[calc(100%+2rem)]" />
        <HeroCards v-else class="mt-10" />
      </section>

      <!-- Como funciona (galeria horizontal com controle flutuante estilo Apple Highlights) -->
      <section id="como-funciona" class="scroll-mt-11 overflow-hidden bg-[#f5f5f7] py-24 md:py-32">
        <div class="mx-auto flex max-w-[980px] flex-col justify-between gap-4 px-4 md:flex-row md:items-end">
          <div>
            <p class="revela text-[17px] font-semibold text-[#6e6e73] md:text-[21px]">Como funciona</p>
            <h2 class="revela mt-2 max-w-[720px] text-[40px] leading-[1.08] font-display font-semibold tracking-[-0.015em] md:text-[56px]">
              Uma fila online, por cotas.
            </h2>
          </div>
          <RouterLink to="/como-funciona" class="revela text-[17px] text-[#0066cc] hover:underline">Testar o simulador de cotas ›</RouterLink>
        </div>
        <GaleriaPassos class="revela mt-12" />
      </section>

      <!-- Para quem -->
      <section id="para-quem" class="scroll-mt-11 px-4 py-24 md:py-32">
        <div class="mx-auto max-w-[1024px]">
          <h2 class="revela text-center text-[40px] leading-[1.08] font-display font-semibold tracking-[-0.01em] md:text-[56px]">Uma interface para cada um.</h2>
          <p class="revela mx-auto mt-4 max-w-[640px] text-center text-[19px] text-black/60 md:text-[21px]">Cada perfil entra com o próprio login e vê só o que importa para ele.</p>
          <div class="revela mt-8 flex justify-center">
            <div class="inline-flex max-w-full overflow-x-auto rounded-full bg-[#f0f0f2] p-1" role="group" aria-label="Escolha o perfil">
              <button
                v-for="(p, i) in PERFIS"
                :key="p.nome"
                type="button"
                :aria-pressed="perfil === i"
                class="shrink-0 rounded-full px-3 py-2 text-[14px] transition-colors duration-300 cursor-pointer sm:px-4 sm:text-[15px] md:px-6 md:text-[17px]"
                :class="perfil === i ? 'bg-black text-white' : 'text-black/80 hover:text-black'"
                @click="perfil = i"
              >
                {{ p.nome }}
              </button>
            </div>
          </div>
          <InterfaceCarrossel v-if="celular" class="mt-6" :perfil="PERFIS[perfil].id" />
          <InterfacePainel v-else class="mt-8" :perfil="PERFIS[perfil].id" />
          <div class="revela mt-10 text-center">
            <RouterLink to="/perfis" class="text-[17px] text-[#0066cc] hover:underline">Ver responsabilidades e glossário ›</RouterLink>
          </div>
        </div>
      </section>

      <!-- Diferenciais -->
      <section id="diferenciais" class="scroll-mt-11 bg-[#f5f5f7] px-4 py-24 md:py-32">
        <div class="mx-auto max-w-[980px]">
          <h2 class="revela text-center text-[40px] leading-[1.08] font-display font-semibold tracking-[-0.01em] md:text-[56px]">Por que funciona.</h2>
          <!-- Acordeão (um aberto por vez): pergunta + "+" que vira "×"; a resposta abre animando a altura (grid 0fr → 1fr) -->
          <div class="revela mx-auto mt-12 max-w-[880px] border-t border-black/10">
            <div v-for="(d, i) in DIFERENCIAIS" :key="d.titulo" class="border-b border-black/10">
              <h3>
                <button
                  :id="`dif-b-${i}`"
                  type="button"
                  class="flex w-full items-center justify-between gap-6 py-6 text-left text-[17px] font-medium text-[#1d1d1f] cursor-pointer md:text-[19px]"
                  :aria-expanded="aberto === i"
                  :aria-controls="`dif-r-${i}`"
                  @click="aberto = aberto === i ? -1 : i"
                >
                  {{ d.titulo }}
                  <svg
                    class="size-5 shrink-0 text-[#0066cc] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                    :class="aberto === i && 'rotate-45'"
                    viewBox="0 0 20 20"
                    aria-hidden="true"
                  >
                    <path d="M10 3v14M3 10h14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
                  </svg>
                </button>
              </h3>
              <div
                :id="`dif-r-${i}`"
                role="region"
                :aria-labelledby="`dif-b-${i}`"
                class="grid transition-[grid-template-rows] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                :class="aberto === i ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
              >
                <div class="overflow-hidden" :inert="aberto !== i">
                  <p class="max-w-[640px] pb-7 text-[15px] leading-relaxed text-black/60 md:text-[17px]">{{ d.texto }}</p>
                </div>
              </div>
            </div>
          </div>

        </div>
      </section>

      <!-- Chamada final -->
      <section class="px-4 py-24 text-center md:py-32">
        <h2 class="revela mx-auto max-w-[760px] text-[40px] leading-[1.08] font-display font-semibold tracking-[-0.01em] md:text-[56px]">Veja a operação ao vivo.</h2>
        <p class="revela mx-auto mt-4 max-w-[560px] text-[19px] text-black/60">Caminhões saindo na hora certa, do interior até o porto, em tempo real.</p>
        <div class="revela mt-8"><Botao to="/mapa" texto="Abrir o mapa" /></div>
      </section>
    </main>

    <FooterSite />
  </div>
</template>
