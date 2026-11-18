<script setup lang="ts">
// Página dedicada "/transparencia": painel público de espera por terminal (referência Port Botany / Paranaguá),
// auditoria aberta do cálculo de cotas (exportação e importação), governança de cota de API e perguntas frequentes.
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { semMovimento } from '../animacoes'
import Botao from '../components/Botao.vue'
import Icone from '../components/Icone.vue'
import FooterSite from '../components/FooterSite.vue'
import NavSite from '../components/NavSite.vue'
import VideoLoop from '../components/VideoLoop.vue'

gsap.registerPlugin(ScrollTrigger)

const TERMINAIS = [
  {
    nome: 'Corredor de Exportação · Berço 101',
    operacao: 'Exportação · Soja em grão',
    status: 'operando',
    fluxo: '10 cam/h',
    esperaPatio: '16 min',
    vagas: '14 / 40 ocupadas',
  },
  {
    nome: 'Terminal Graneleiro · Berço 102',
    operacao: 'Importação · Fertilizantes',
    status: 'operando',
    fluxo: '8 cam/h',
    esperaPatio: '21 min',
    vagas: '19 / 35 ocupadas',
  },
  {
    nome: 'Terminal Multipropósito · Berço 201',
    operacao: 'Exportação e Importação · Aço',
    status: 'operando',
    fluxo: '6 cam/h',
    esperaPatio: '11 min',
    vagas: '8 / 30 ocupadas',
  },
]

const navioAuditado = ref<'exp' | 'imp'>('exp')

const AUDITORIAS = {
  exp: {
    navio: 'MV Babitonga Grain',
    modalidade: 'Exportação · Caminhão chega cheio (37 t)',
    formulaSaldo: 'ceil((toneladasNoNavio − toneladasJaNoArmazem) / 37)',
    capacidadeTurno: 80,
    passos: [
      { etapa: '1. Teto físico do turno', detalhe: '10 cam/h × 8 horas restantes = 80 cotas disponíveis no período.' },
      { etapa: '2. Conversão de saldo em viagens', detalhe: 'Empresa A falta 2.960 t (80 cam.) · Empresa B falta 1.850 t (50 cam.) · Empresa C falta 1.110 t (30 cam.). Soma = 160 viagens.' },
      { etapa: '3. Divisão proporcional exata', detalhe: 'Empresa A recebe floor(80 × 80/160) = 40 cotas · Empresa B recebe 25 cotas · Empresa C recebe 15 cotas.' },
      { etapa: '4. Verificação de teto e sobras', detalhe: 'Soma alocada = 80 cotas (100% da capacidade). Nenhuma empresa recebeu acima do próprio saldo.' },
    ],
  },
  imp: {
    navio: 'MV Atlântico Sul',
    modalidade: 'Importação · Caminhão chega vazio para retirar fertilizante',
    formulaSaldo: 'ceil((toneladasNoNavio − toneladasJaRetiradas) / 37)',
    capacidadeTurno: 64,
    passos: [
      { etapa: '1. Teto físico do turno', detalhe: '8 cam/h × 8 horas restantes = 64 cotas de retirada disponíveis.' },
      { etapa: '2. Saldo pendente de retirada', detalhe: 'Importadora X falta retirar 2.220 t (60 cam.) · Cooperativa Y falta retirar 1.480 t (40 cam.). Soma = 100 viagens.' },
      { etapa: '3. Divisão proporcional com arredondamento', detalhe: 'Importadora X: floor(64 × 60/100) = 38 cotas (fração 0,4) · Cooperativa Y: floor(64 × 40/100) = 25 cotas (fração 0,6).' },
      { etapa: '4. Regra de sobra', detalhe: 'A 1 cota restante da fração vai para o maior saldo no navio (Importadora X → 39 cotas; Cooperativa Y → 25 cotas).' },
    ],
  },
}

const auditoria = computed(() => AUDITORIAS[navioAuditado.value])

const PERGUNTAS = [
  {
    p: 'Por que não usar uma fila única por ordem de quem cadastra primeiro?',
    r: 'Em filas por ordem de clique, grandes operadoras com equipes automatizadas esgotam todas as janelas da manhã em segundos. Ao atrelar a cota ao saldo real de carga no navio, pequenos exportadores e cooperativas têm seu espaço matematicamente garantido.',
  },
  {
    p: 'Os concorrentes conseguem ver quanto cada empresa está embarcando?',
    r: 'Não. O painel público exibe apenas a ocupação agregada por terminal, o fluxo da BR-280 e o tempo médio de pátio. Cada empresa vê a explicação matemática da sua própria participação sem expor contratos privados de terceiros.',
  },
  {
    p: 'Como o sistema funciona tanto para exportação quanto para importação?',
    r: 'A lógica espelha o sentido da carga: na exportação (soja, milho), desconta-se o que já entrou no armazém; na importação (fertilizantes, bobinas), desconta-se o que já foi retirado do navio, chamando os caminhões vazios no ritmo exato da descarga portuária.',
  },
  {
    p: 'E se o caminhão atrasar na estrada por um imprevisto mecânico?',
    r: 'Há uma tolerância automática de 60 minutos após o fim da janela. Passado esse limite, a vaga não se perde para o porto: ela é transferida imediatamente para o próximo veículo na fila interna da mesma empresa ou devolvida ao Pool.',
  },
  {
    p: 'O sistema para de funcionar se a cota gratuita da API de trânsito acabar?',
    r: 'Não. O servidor monitora cada requisição diária. Ao atingir 2.200 chamadas, entra em modo econômico; ao chegar a 2.450, chaveia automaticamente para o roteador aberto OSRM, mantendo a operação 24 horas no ar sem custo.',
  },
]

const faqAberto = ref(0)

const raiz = ref<HTMLElement>()
let ctx: gsap.Context | null = null
onMounted(() => {
  if (semMovimento()) return
  ctx = gsap.context(() => {
    gsap.from('.entra', { opacity: 0, y: 22, duration: 0.85, ease: 'power3.out', stagger: 0.08 })
    for (const el of gsap.utils.toArray<HTMLElement>('.revela')) {
      gsap.from(el, { opacity: 0, y: 28, duration: 0.85, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } })
    }
  }, raiz.value)
})
onBeforeUnmount(() => ctx?.revert())
</script>

<template>
  <div ref="raiz" class="min-h-full bg-white text-[#1d1d1f] tracking-[-0.022em]">
    <NavSite />

    <main>
      <!-- Cabeçalho -->
      <section class="px-4 pt-16 pb-20 md:pt-24">
        <div class="mx-auto max-w-[980px]">
          <p class="entra text-[17px] font-semibold text-[#6e6e73] md:text-[21px]">Transparência</p>
          <h1 class="entra mt-3 max-w-[820px] text-[42px] leading-[1.05] font-display font-semibold tracking-[-0.018em] md:text-[68px]">
            Nenhuma caixa-preta entre o navio e a rodovia.
          </h1>
          <p class="entra mt-6 max-w-[720px] text-[21px] leading-[1.38] font-semibold tracking-[-0.012em] text-[#6e6e73] md:text-[26px]">
            Prefeitura, porto, empresas e população enxergam a mesma verdade operacional.
            <span class="text-[#1d1d1f]">Cada janela liberada tem cálculo aberto e auditável.</span>
          </p>
        </div>
              <div class="entra mx-auto mt-14 aspect-video max-w-[1180px] overflow-hidden rounded-[28px] bg-[#eef0f6] shadow-[0_30px_80px_rgb(20_30_60/0.12)]">
          <VideoLoop nome="abertura-transparencia" />
        </div>
      </section>

      <!-- Como funciona desta página (vídeo do Remotion) -->
      <section class="px-4 pb-24 md:pb-32">
        <div class="revela mx-auto aspect-video max-w-[1180px] overflow-hidden rounded-[28px] bg-[#eef0f6]">
          <VideoLoop nome="como-transparencia" />
        </div>
      </section>

      <!-- 1. Painel público dos terminais -->
      <section id="terminais" class="scroll-mt-11 bg-[#f5f5f7] px-4 py-24 md:py-32">
        <div class="mx-auto max-w-[980px]">
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="revela text-[17px] font-semibold text-[#6e6e73]">Painel público</p>
              <h2 class="revela mt-2 text-[36px] leading-[1.08] font-display font-semibold tracking-[-0.015em] md:text-[52px]">
                Situação consolidada por terminal.
              </h2>
            </div>
            <span class="revela inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[13px] font-medium text-[#1d1d1f]">
              <span class="size-2 rounded-full bg-[#05944f]" /> BR-280 operando sem retenção
            </span>
          </div>

          <div class="mt-12 grid gap-5 md:grid-cols-3">
            <article v-for="t in TERMINAIS" :key="t.nome" class="revela flex flex-col justify-between rounded-[28px] bg-white p-7">
              <div>
                <div class="flex items-center justify-between gap-2">
                  <span class="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#05944f]">
                    <span class="size-2 rounded-full bg-[#05944f]" /> Operando
                  </span>
                  <span class="num font-mono text-[12px] text-[#6e6e73]">{{ t.fluxo }}</span>
                </div>
                <h3 class="mt-3 text-[20px] leading-snug font-semibold text-[#1d1d1f]">{{ t.nome }}</h3>
                <p class="mt-1 text-[14px] text-[#6e6e73]">{{ t.operacao }}</p>
              </div>

              <div class="mt-8 border-t border-black/8 pt-5">
                <p class="text-[12px] font-medium text-[#86868b]">Espera média no pátio</p>
                <div class="mt-1 flex items-baseline justify-between">
                  <span class="num font-display text-[34px] leading-none font-semibold text-[#1d1d1f]">{{ t.esperaPatio }}</span>
                  <span class="num text-[13px] text-[#6e6e73]">{{ t.vagas }}</span>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      <!-- 2. Auditoria passo a passo (Exportação e Importação) -->
      <section id="auditoria" class="scroll-mt-11 px-4 py-24 md:py-32">
        <div class="mx-auto max-w-[980px]">
          <div class="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div class="max-w-[620px]">
              <p class="revela text-[17px] font-semibold text-[#6e6e73]">Auditoria aberta</p>
              <h2 class="revela mt-2 text-[36px] leading-[1.08] font-display font-semibold tracking-[-0.015em] md:text-[52px]">
                Como cada cota é explicada na tela.
              </h2>
            </div>

            <div class="revela inline-flex self-start rounded-full bg-[#f0f0f2] p-1 text-[14px] font-medium">
              <button
                type="button"
                class="rounded-full px-4 py-1.5 transition-colors cursor-pointer"
                :class="navioAuditado === 'exp' ? 'bg-black text-white' : 'text-black/75 hover:text-black'"
                @click="navioAuditado = 'exp'"
              >
                Exportação (Soja)
              </button>
              <button
                type="button"
                class="rounded-full px-4 py-1.5 transition-colors cursor-pointer"
                :class="navioAuditado === 'imp' ? 'bg-black text-white' : 'text-black/75 hover:text-black'"
                @click="navioAuditado = 'imp'"
              >
                Importação (Fertilizante)
              </button>
            </div>
          </div>

          <div class="revela mt-12 rounded-[28px] bg-[#f5f5f7] p-7 md:p-10">
            <div class="flex flex-wrap items-baseline justify-between gap-4 border-b border-black/10 pb-6">
              <div>
                <h3 class="text-[24px] font-semibold text-[#1d1d1f]">{{ auditoria.navio }}</h3>
                <p class="mt-1 text-[15px] text-[#6e6e73]">{{ auditoria.modalidade }}</p>
              </div>
              <code class="rounded-full bg-white px-3.5 py-1.5 font-mono text-[12px] text-[#1d1d1f]">{{ auditoria.formulaSaldo }}</code>
            </div>

            <div class="mt-8 grid gap-6 md:grid-cols-2">
              <div v-for="p in auditoria.passos" :key="p.etapa" class="rounded-2xl bg-white p-6">
                <p class="text-[15px] font-semibold text-[#1d1d1f]">{{ p.etapa }}</p>
                <p class="mt-2 text-[14px] leading-relaxed text-[#6e6e73]">{{ p.detalhe }}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 3. Resiliência e custo zero (seção escura) -->
      <section id="resiliencia" class="scroll-mt-11 bg-black px-4 py-24 text-[#f5f5f7] md:py-32">
        <div class="mx-auto max-w-[980px]">
          <p class="revela text-[17px] font-semibold text-[#86868b]">Arquitetura resiliente</p>
          <h2 class="revela mt-2 max-w-[720px] text-[36px] leading-[1.08] font-display font-semibold tracking-[-0.015em] md:text-[52px]">
            Desenhado para nunca sair do ar por limite de API.
          </h2>
          <p class="revela mt-4 max-w-[660px] text-[18px] leading-relaxed text-[#86868b]">
            O módulo de rotas combina trânsito comercial em tempo real com degradação graciosa em três estágios automáticos ao longo do dia.
          </p>

          <div class="mt-14 grid gap-10 border-t border-white/15 pt-12 md:grid-cols-3">
            <div class="revela">
              <p class="num font-display text-[40px] leading-none font-semibold text-[#f5f5f7]">0 – 2.200</p>
              <p class="mt-3 text-[16px] font-semibold text-[#f5f5f7]">Tempo real completo</p>
              <p class="mt-2 text-[15px] leading-relaxed text-[#86868b]">
                Roteamento TomTom Truck com trânsito ao vivo e recálculo preventivo a cada 15 minutos na origem.
              </p>
            </div>
            <div class="revela">
              <p class="num font-display text-[40px] leading-none font-semibold text-[#f5f5f7]">2.200 – 2.450</p>
              <p class="mt-3 text-[16px] font-semibold text-[#f5f5f7]">Modo econômico</p>
              <p class="mt-2 text-[15px] leading-relaxed text-[#86868b]">
                Cache inteligente por faixa de 15 minutos e intervalo ampliado para preservar a franquia diária gratuita.
              </p>
            </div>
            <div class="revela">
              <p class="num font-display text-[40px] leading-none font-semibold text-[#f5f5f7]">2.450+</p>
              <p class="mt-3 text-[16px] font-semibold text-[#f5f5f7]">Reserva aberta OSRM</p>
              <p class="mt-2 text-[15px] leading-relaxed text-[#86868b]">
                Transição transparente para o motor público OSRM com aviso claro de estimativa sem trânsito na interface.
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- 4. Perguntas frequentes -->
      <section id="faq" class="scroll-mt-11 px-4 py-24 md:py-32">
        <div class="mx-auto max-w-[880px]">
          <h2 class="revela text-center text-[36px] leading-[1.08] font-display font-semibold tracking-[-0.015em] md:text-[52px]">
            Perguntas frequentes.
          </h2>

          <div class="revela mt-12 border-t border-black/10">
            <div v-for="(item, i) in PERGUNTAS" :key="item.p" class="border-b border-black/10">
              <h3>
                <button
                  :id="`faq-b-${i}`"
                  type="button"
                  class="flex w-full items-center justify-between gap-6 py-6 text-left text-[17px] font-medium text-[#1d1d1f] cursor-pointer md:text-[19px]"
                  :aria-expanded="faqAberto === i"
                  :aria-controls="`faq-r-${i}`"
                  @click="faqAberto = faqAberto === i ? -1 : i"
                >
                  {{ item.p }}
                  <Icone nome="plus" class="shrink-0 text-[20px] text-[#0066cc] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" :class="faqAberto === i && 'rotate-45'" />
                </button>
              </h3>
              <div
                :id="`faq-r-${i}`"
                role="region"
                :aria-labelledby="`faq-b-${i}`"
                class="grid transition-[grid-template-rows] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                :class="faqAberto === i ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
              >
                <div class="overflow-hidden" :inert="faqAberto !== i">
                  <p class="max-w-[700px] pb-7 text-[15px] leading-relaxed text-[#6e6e73] md:text-[17px]">{{ item.r }}</p>
                </div>
              </div>
            </div>
          </div>

          <div class="revela mt-20 text-center">
            <h2 class="text-[32px] leading-tight font-display font-semibold tracking-[-0.015em] md:text-[44px]">
              Pronto para acompanhar a operação em tempo real?
            </h2>
            <div class="mt-7">
              <Botao to="/login" texto="Entrar" />
            </div>
          </div>
        </div>
      </section>
    </main>

    <FooterSite />
  </div>
</template>
