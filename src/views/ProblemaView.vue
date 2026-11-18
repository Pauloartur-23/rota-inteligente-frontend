<script setup lang="ts">
// Página dedicada "/problema": diagnóstico completo da BR-280, curva horária animada com GSAP (pico vs. escalonamento),
// os cinco gatilhos operacionais e os quatro casos internacionais estudados pela equipe.
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { semMovimento } from '../animacoes'
import Botao from '../components/Botao.vue'
import FooterSite from '../components/FooterSite.vue'
import NavSite from '../components/NavSite.vue'
import VideoLoop from '../components/VideoLoop.vue'

gsap.registerPlugin(ScrollTrigger)

const modoCurva = ref<'pico' | 'escalonado'>('pico')

const HORAS = ['06h', '07h', '08h', '09h', '10h', '11h', '12h', '13h', '14h', '15h', '16h', '17h']
const CURVAS = {
  pico: [42, 96, 132, 124, 88, 52, 38, 94, 118, 108, 64, 34],
  escalonado: [55, 60, 60, 58, 60, 56, 54, 60, 58, 60, 55, 50],
}
const TETO = 60
const barras = reactive(CURVAS.pico.map((v) => ({ valor: v })))

watch(modoCurva, (novo) => {
  const alvo = CURVAS[novo]
  barras.forEach((b, i) => {
    gsap.to(b, {
      valor: alvo[i],
      duration: semMovimento() ? 0 : 0.7,
      ease: 'expo.out',
      delay: semMovimento() ? 0 : i * 0.025,
    })
  })
})

const GATILHOS = [
  {
    numero: '01',
    titulo: 'Demanda precipitada',
    texto: 'Sem visibilidade sobre os berços, cada exportador despacha sua frota no mesmo horário comercial, concentrando centenas de carretas logo cedo.',
  },
  {
    numero: '02',
    titulo: 'Chuva e neblina no granel',
    texto: 'Soja, milho e fertilizantes não podem operar sob chuva. Quando o embarque pausa e o armazém atinge o limite, quem já saiu trava na pista.',
  },
  {
    numero: '03',
    titulo: 'Fila marítima de até 17 dias',
    texto: 'Navios de fertilizante aguardam em média 12 dias na baía. Qualquer atraso na atracação altera em cascata o giro dos armazéns em terra.',
  },
  {
    numero: '04',
    titulo: 'Pico de safra em março e abril',
    texto: 'No escoamento da safra de grãos, o volume diário supera a capacidade viária da rodovia simples se não houver janelas distribuídas.',
  },
  {
    numero: '05',
    titulo: 'Pátios privados e isolados',
    texto: 'Os pátios atuais pertencem a operadores individuais. Falta uma camada pública e neutra que enxergue todos os terminais ao mesmo tempo.',
  },
  {
    numero: '06',
    titulo: 'Conflito urbano e turístico',
    texto: 'A BR-280 e a SC-415 atendem moradores, trabalhadores portuários e mais de 200 mil turistas no verão no mesmo corredor viário.',
  },
]

const REFERENCIAS = [
  {
    nome: 'Carga Online',
    local: 'Porto de Paranaguá · PR',
    metrica: '2.500+ cam/dia',
    resumo: 'Sistema público desenvolvido pela Celepar. O caminhão só sai da origem quando há cota vinculada a espaço no armazém e navio programado. Eliminou as filas históricas na BR-277 desde 2011.',
  },
  {
    nome: 'STOP 5.0',
    local: 'Rosário · Argentina',
    metrica: '90% no turno',
    resumo: 'Faixas horárias obrigatórias para caminhões de grãos com fiscalização em um anel rodoviário de 30 km ao redor dos terminais portuários.',
  },
  {
    nome: 'Cheguei',
    local: 'Rondonópolis · MT',
    metrica: '11h → 2h',
    resumo: 'Fila virtual coordenada por cerca eletrônica GPS. O motorista acompanha sua chamada em tempo real e espera fora da rodovia de acesso.',
  },
  {
    nome: 'Port Botany e Vancouver',
    local: 'Austrália e Canadá',
    metrica: 'SLA bilateral',
    resumo: 'Janelas auditadas com painéis públicos de tempo de espera por terminal e responsabilidade compartilhada por atrasos.',
  },
]

const raiz = ref<HTMLElement>()
let ctx: gsap.Context | null = null
onMounted(() => {
  if (semMovimento()) return
  ctx = gsap.context(() => {
    gsap.from('.entra', { opacity: 0, y: 22, duration: 0.85, ease: 'power3.out', stagger: 0.08 })
    for (const el of gsap.utils.toArray<HTMLElement>('.revela')) {
      gsap.from(el, { opacity: 0, y: 30, duration: 0.85, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } })
    }
  }, raiz.value)
})
onBeforeUnmount(() => ctx?.revert())
</script>

<template>
  <div ref="raiz" class="min-h-full bg-white text-[#1d1d1f] tracking-[-0.022em]">
    <NavSite />

    <main>
      <!-- Cabeçalho da página -->
      <section id="gargalo" class="px-4 pt-16 pb-20 md:pt-24 md:pb-28">
        <div class="mx-auto max-w-[980px]">
          <p class="entra text-[17px] font-semibold text-[#6e6e73] md:text-[21px]">O problema</p>
          <h1 class="entra mt-3 max-w-[820px] text-[42px] leading-[1.05] font-display font-semibold tracking-[-0.018em] md:text-[68px]">
            Um porto de 1.500 caminhões preso em uma pista simples.
          </h1>
          <p class="entra mt-6 max-w-[720px] text-[21px] leading-[1.38] font-semibold tracking-[-0.012em] text-[#6e6e73] md:text-[26px]">
            São Francisco do Sul é o maior porto de Santa Catarina em volume de carga.
            <span class="text-[#1d1d1f]">Mas toda a operação terrestre depende de um único corredor rodoviário: a BR-280.</span>
          </p>

          <!-- Três fatos estruturais -->
          <div class="entra mt-16 grid gap-8 border-t border-black/10 pt-12 md:grid-cols-3">
            <div>
              <p class="num text-[44px] leading-none font-display font-semibold tracking-[-0.02em] md:text-[54px]">2022</p>
              <p class="mt-3 text-[15px] leading-relaxed text-[#6e6e73]">
                Ano desde o qual as obras de duplicação do lote Araquari–São Francisco do Sul seguem paralisadas no trecho crítico.
              </p>
            </div>
            <div>
              <p class="num text-[44px] leading-none font-display font-semibold tracking-[-0.02em] md:text-[54px]">1.000 vs 1.500</p>
              <p class="mt-3 text-[15px] leading-relaxed text-[#6e6e73]">
                Os terminais somam capacidade para cerca de 1.500 caminhões/dia, mas o acesso sem coordenação satura perto de 1.000.
              </p>
            </div>
            <div>
              <p class="num text-[44px] leading-none font-display font-semibold tracking-[-0.02em] md:text-[54px]">200 mil+</p>
              <p class="mt-3 text-[15px] leading-relaxed text-[#6e6e73]">
                Turistas utilizam o trevo da BR-280 com a SC-415 no verão, dividindo a mesma faixa com carretas de grãos e aço.
              </p>
            </div>
          </div>
        </div>
              <div class="entra mx-auto mt-14 aspect-video max-w-[1180px] overflow-hidden rounded-[28px] bg-[#eef0f6] shadow-[0_30px_80px_rgb(20_30_60/0.12)]">
          <VideoLoop nome="abertura-problema" />
        </div>
      </section>

      <!-- Como funciona desta página (vídeo do Remotion) -->
      <section class="px-4 pb-24 md:pb-32">
        <div class="revela mx-auto aspect-video max-w-[1180px] overflow-hidden rounded-[28px] bg-[#eef0f6]">
          <VideoLoop nome="como-problema" />
        </div>
      </section>

      <!-- Curva horária interativa -->
      <section id="curva" class="scroll-mt-11 bg-[#f5f5f7] px-4 py-24 md:py-32">
        <div class="mx-auto max-w-[980px]">
          <div class="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div class="max-w-[620px]">
              <p class="revela text-[17px] font-semibold text-[#6e6e73]">Descompasso horário</p>
              <h2 class="revela mt-2 text-[36px] leading-[1.08] font-display font-semibold tracking-[-0.015em] md:text-[52px]">
                O problema não é o volume do dia. É todo mundo chegar junto.
              </h2>
            </div>

            <!-- Seletor deslizante claro -->
            <div class="revela relative inline-grid self-start rounded-full bg-[#e3e3e8] p-1 text-[14px] font-medium grid-cols-2">
              <span
                class="pointer-events-none absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-full bg-[#1d1d1f] transition-transform duration-400 ease-[cubic-bezier(0.22,1,0.36,1)]"
                :class="modoCurva === 'escalonado' ? 'translate-x-full' : 'translate-x-0'"
              />
              <button
                type="button"
                class="relative z-10 rounded-full px-4 py-1.5 transition-colors cursor-pointer"
                :class="modoCurva === 'pico' ? 'text-white' : 'text-[#1d1d1f]/70 hover:text-[#1d1d1f]'"
                @click="modoCurva = 'pico'"
              >
                Chegada livre
              </button>
              <button
                type="button"
                class="relative z-10 rounded-full px-4 py-1.5 transition-colors cursor-pointer"
                :class="modoCurva === 'escalonado' ? 'text-white' : 'text-[#1d1d1f]/70 hover:text-[#1d1d1f]'"
                @click="modoCurva = 'escalonado'"
              >
                Por janelas
              </button>
            </div>
          </div>

          <!-- Gráfico de barras limpo -->
          <div class="revela mt-12 rounded-[28px] bg-white p-7 md:p-10">
            <div class="flex flex-wrap items-center justify-between gap-3 text-[13px] text-[#6e6e73]">
              <span>Caminhões chegando por hora no acesso portuário</span>
              <span class="inline-flex items-center gap-2 font-medium text-[#1d1d1f]">
                <span class="h-[2px] w-5 bg-[#1d1d1f]" /> Capacidade de absorção (60 cam/h)
              </span>
            </div>

            <div class="relative mt-8 h-[240px] pt-6">
              <!-- Linha do teto de capacidade (60 de 150 = 40% a partir da base) -->
              <div class="pointer-events-none absolute right-0 bottom-[40%] left-0 border-t border-dashed border-black/30" />

              <div class="grid h-full grid-cols-12 items-end gap-2 sm:gap-3.5">
                <div v-for="(b, i) in barras" :key="HORAS[i]" class="flex h-full flex-col items-center justify-end">
                  <span class="num mb-2 text-[11px] font-medium text-[#6e6e73]">{{ Math.round(b.valor) }}</span>
                  <div class="flex h-[180px] w-full items-end">
                    <div
                      class="w-full rounded-t-lg transition-colors duration-400"
                      :style="{
                        height: `${Math.min(100, (b.valor / 150) * 100)}%`,
                        background: b.valor > TETO ? '#e11900' : modoCurva === 'escalonado' ? '#05944f' : '#276ef1',
                      }"
                    />
                  </div>
                  <span class="mt-2.5 text-[11px] font-medium text-[#86868b]">{{ HORAS[i] }}</span>
                </div>
              </div>
            </div>

            <p class="mt-6 border-t border-black/8 pt-5 text-[15px] leading-relaxed text-[#6e6e73]">
              {{
                modoCurva === 'pico'
                  ? 'Acima da linha tracejada, cada caminhão excedente vira fila parada no acostamento da BR-280 e no trevo da SC-415.'
                  : 'Com cotas distribuídas em janelas de 1 hora, o mesmo volume diário é atendido sem ultrapassar o limite viário em nenhum horário.'
              }}
            </p>
          </div>
        </div>
      </section>

      <!-- Os seis gatilhos operacionais (seção escura) -->
      <section id="gatilhos" class="scroll-mt-11 bg-black px-4 py-24 text-[#f5f5f7] md:py-32">
        <div class="mx-auto max-w-[980px]">
          <p class="revela text-[17px] font-semibold text-[#86868b]">Causas na origem</p>
          <h2 class="revela mt-2 max-w-[700px] text-[36px] leading-[1.08] font-display font-semibold tracking-[-0.015em] md:text-[52px]">
            Seis fatores que transformam atraso no berço em fila na rodovia.
          </h2>

          <div class="mt-14 grid gap-x-10 gap-y-12 border-t border-white/15 pt-12 sm:grid-cols-2 lg:grid-cols-3">
            <article v-for="g in GATILHOS" :key="g.numero" class="revela">
              <p class="num font-mono text-[13px] font-medium text-[#86868b]">{{ g.numero }}</p>
              <h3 class="mt-2 text-[21px] font-semibold text-[#f5f5f7]">{{ g.titulo }}</h3>
              <p class="mt-2.5 text-[15px] leading-relaxed text-[#86868b]">{{ g.texto }}</p>
            </article>
          </div>
        </div>
      </section>

      <!-- Referências estudadas -->
      <section id="referencias" class="scroll-mt-11 px-4 py-24 md:py-32">
        <div class="mx-auto max-w-[980px]">
          <p class="revela text-[17px] font-semibold text-[#6e6e73]">Referências estudadas</p>
          <h2 class="revela mt-2 max-w-[720px] text-[36px] leading-[1.08] font-display font-semibold tracking-[-0.015em] md:text-[52px]">
            Portos que já resolveram esse exato problema.
          </h2>

          <div class="mt-12 grid gap-5 md:grid-cols-2">
            <article v-for="r in REFERENCIAS" :key="r.nome" class="revela flex flex-col justify-between rounded-[28px] bg-[#f5f5f7] p-8">
              <div>
                <div class="flex items-baseline justify-between gap-4">
                  <p class="text-[14px] font-medium text-[#6e6e73]">{{ r.local }}</p>
                  <span class="num font-display text-[22px] font-semibold text-[#1d1d1f]">{{ r.metrica }}</span>
                </div>
                <h3 class="mt-2 text-[24px] font-semibold text-[#1d1d1f]">{{ r.nome }}</h3>
                <p class="mt-3 text-[15px] leading-relaxed text-[#6e6e73]">{{ r.resumo }}</p>
              </div>
            </article>
          </div>

          <!-- Próximo passo -->
          <div class="revela mt-20 flex flex-col items-center border-t border-black/10 pt-16 text-center">
            <h2 class="text-[32px] leading-tight font-display font-semibold tracking-[-0.015em] md:text-[44px]">
              Veja como adaptamos essas regras para São Francisco do Sul.
            </h2>
            <div class="mt-7 flex flex-wrap items-center justify-center gap-6">
              <Botao to="/como-funciona" texto="Explorar como funciona" />
            </div>
          </div>
        </div>
      </section>
    </main>

    <FooterSite />
  </div>
</template>
