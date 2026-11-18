<script setup lang="ts">
// Página dedicada "/como-funciona": simulador interativo com a matemática exata do algoritmo de cotas (docs/PROMPT.md),
// calculadora de horário de saída por cidade de origem e regras de contingência (chuva, tolerância e pool).
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { semMovimento } from '../animacoes'
import Botao from '../components/Botao.vue'
import FooterSite from '../components/FooterSite.vue'
import NavSite from '../components/NavSite.vue'
import VideoLoop from '../components/VideoLoop.vue'

gsap.registerPlugin(ScrollTrigger)

// --- 1. Simulador real do algoritmo de cotas (mesma regra de services/cotas.ts) ---
const capacidadeHora = ref(10)
const horasRestantes = ref(8)
const pausado = ref(false)

const empresas = reactive([
  { nome: 'Empresa A', tipo: 'Exportador · Soja', faltaTon: 2960 },
  { nome: 'Empresa B', tipo: 'Cooperativa · Milho', faltaTon: 2050 },
  { nome: 'Empresa C', tipo: 'Trading · Farelo', faltaTon: 1300 },
  { nome: 'Empresa D', tipo: 'Exportador · Granel', faltaTon: 555 },
])

const resultadoCotas = computed(() => {
  const bruta = pausado.value ? 0 : capacidadeHora.value * horasRestantes.value
  const saldos = empresas.map((e) => Math.max(0, Math.ceil(e.faltaTon / 37)))
  const somaSaldos = saldos.reduce((a, b) => a + b, 0)
  const cotasDoDia = Math.min(bruta, somaSaldos)

  if (cotasDoDia === 0 || somaSaldos === 0) {
    return {
      cotasDoDia: 0,
      somaSaldos,
      itens: empresas.map((e, i) => ({ ...e, saldoCam: saldos[i], cotas: 0, pct: 0 })),
    }
  }

  const exatas = saldos.map((s) => (cotasDoDia * s) / somaSaldos)
  const cotas = exatas.map((v, i) => Math.min(saldos[i], Math.floor(v)))
  let sobra = cotasDoDia - cotas.reduce((a, b) => a + b, 0)

  // Sobras do arredondamento vão para quem tem maior saldo (respeitando o teto do saldo)
  const ordem = saldos
    .map((s, i) => ({ i, s, frac: exatas[i] - Math.floor(exatas[i]) }))
    .sort((a, b) => b.s - a.s || b.frac - a.frac)

  for (const { i } of ordem) {
    if (sobra <= 0) break
    if (cotas[i] < saldos[i]) {
      cotas[i]++
      sobra--
    }
  }

  return {
    cotasDoDia,
    somaSaldos,
    itens: empresas.map((e, i) => ({
      ...e,
      saldoCam: saldos[i],
      cotas: cotas[i],
      pct: Math.round((cotas[i] / cotasDoDia) * 100),
    })),
  }
})

// --- 2. Calculadora de horário de saída por cidade de origem (janela 09h00–10h00) ---
const ORIGENS = [
  { cidade: 'Joinville (SC)', km: '46,5 km', semTransito: 49, atrasoBr280: 8 },
  { cidade: 'Jaraguá do Sul (SC)', km: '82,0 km', semTransito: 74, atrasoBr280: 11 },
  { cidade: 'Mafra (SC)', km: '154,0 km', semTransito: 136, atrasoBr280: 9 },
  { cidade: 'Canoinhas (SC)', km: '212,0 km', semTransito: 184, atrasoBr280: 10 },
  { cidade: 'Ponta Grossa (PR)', km: '288,0 km', semTransito: 238, atrasoBr280: 12 },
]
const origemIdx = ref(0)
const origemAtual = computed(() => {
  const o = ORIGENS[origemIdx.value]
  const totalMin = o.semTransito + o.atrasoBr280
  // Chegada alvo: 09:00 (540 min do dia). Saída sugerida = partida − 15 min de margem.
  const saidaMin = 9 * 60 - totalMin - 15
  const hh = String(Math.floor(saidaMin / 60)).padStart(2, '0')
  const mm = String(saidaMin % 60).padStart(2, '0')
  return { ...o, totalMin, horaSaida: `${hh}:${mm}` }
})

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
      <!-- Cabeçalho -->
      <section class="px-4 pt-16 pb-20 md:pt-24 md:pb-24">
        <div class="mx-auto max-w-[980px]">
          <p class="entra text-[17px] font-semibold text-[#6e6e73] md:text-[21px]">Como funciona</p>
          <h1 class="entra mt-3 max-w-[840px] text-[42px] leading-[1.05] font-display font-semibold tracking-[-0.018em] md:text-[68px]">
            Da capacidade real no berço à hora certa de ligar o caminhão.
          </h1>
          <p class="entra mt-6 max-w-[720px] text-[21px] leading-[1.38] font-semibold tracking-[-0.012em] text-[#6e6e73] md:text-[26px]">
            Nenhuma empresa fura a fila cadastrando primeiro.
            <span class="text-[#1d1d1f]">O direito de chegada acompanha matematicamente o quanto de carga falta embarcar em cada navio.</span>
          </p>
        </div>
              <div class="entra mx-auto mt-14 aspect-video max-w-[1180px] overflow-hidden rounded-[28px] bg-[#eef0f6] shadow-[0_30px_80px_rgb(20_30_60/0.12)]">
          <VideoLoop nome="abertura-como-funciona" />
        </div>
      </section>

      <!-- Como funciona desta página (vídeo do Remotion) -->
      <section class="px-4 pb-24 md:pb-32">
        <div class="revela mx-auto aspect-video max-w-[1180px] overflow-hidden rounded-[28px] bg-[#eef0f6]">
          <VideoLoop nome="como-como-funciona" />
        </div>
      </section>

      <!-- 1. Simulador interativo de cotas -->
      <section id="simulador" class="scroll-mt-11 bg-[#f5f5f7] px-4 py-24 md:py-32">
        <div class="mx-auto max-w-[980px]">
          <div class="max-w-[680px]">
            <p class="revela text-[17px] font-semibold text-[#6e6e73]">1 · Motor de cotas</p>
            <h2 class="revela mt-2 text-[36px] leading-[1.08] font-display font-semibold tracking-[-0.015em] md:text-[52px]">
              Teste a divisão proporcional ao vivo.
            </h2>
            <p class="revela mt-4 text-[17px] leading-relaxed text-[#6e6e73]">
              Altere a produtividade do terminal, os saldos em toneladas ou simule uma pausa operacional por chuva para ver como as cotas se redistribuem.
            </p>
          </div>

          <div class="revela mt-12 grid gap-6 lg:grid-cols-12">
            <!-- Controles -->
            <div class="flex flex-col justify-between rounded-[28px] bg-white p-7 md:p-8 lg:col-span-5">
              <div class="space-y-6">
                <div class="flex items-center justify-between border-b border-black/8 pb-4">
                  <div>
                    <p class="text-[15px] font-semibold text-[#1d1d1f]">Pausar terminal (chuva)</p>
                    <p class="text-[13px] text-[#6e6e73]">Zera a capacidade do período na hora</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    :aria-checked="pausado"
                    class="relative h-7 w-12 shrink-0 rounded-full transition-colors duration-300 cursor-pointer"
                    :class="pausado ? 'bg-[#e11900]' : 'bg-[#d2d2d7]'"
                    @click="pausado = !pausado"
                  >
                    <span
                      class="absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow-xs transition-transform duration-300"
                      :class="pausado && 'translate-x-5'"
                    />
                  </button>
                </div>

                <div>
                  <div class="flex justify-between text-[14px]">
                    <label for="cap-hora" class="font-medium text-[#1d1d1f]">Descarga por hora</label>
                    <span class="num font-mono font-semibold text-[#1d1d1f]">{{ capacidadeHora }} cam/h</span>
                  </div>
                  <input
                    id="cap-hora"
                    v-model.number="capacidadeHora"
                    type="range"
                    min="4"
                    max="25"
                    :disabled="pausado"
                    class="mt-2 w-full accent-[#1d1d1f] disabled:opacity-40"
                  />
                </div>

                <div>
                  <div class="flex justify-between text-[14px]">
                    <label for="horas-op" class="font-medium text-[#1d1d1f]">Horas restantes no turno</label>
                    <span class="num font-mono font-semibold text-[#1d1d1f]">{{ horasRestantes }} h</span>
                  </div>
                  <input
                    id="horas-op"
                    v-model.number="horasRestantes"
                    type="range"
                    min="2"
                    max="12"
                    :disabled="pausado"
                    class="mt-2 w-full accent-[#1d1d1f] disabled:opacity-40"
                  />
                </div>

                <div class="border-t border-black/8 pt-4 space-y-4">
                  <p class="text-[13px] font-semibold text-[#6e6e73]">Saldo restante no navio (toneladas)</p>
                  <div v-for="e in empresas" :key="e.nome">
                    <div class="flex justify-between text-[13px]">
                      <span class="font-medium text-[#1d1d1f]">{{ e.nome }}</span>
                      <span class="num font-mono text-[#6e6e73]">{{ e.faltaTon.toLocaleString('pt-BR') }} t</span>
                    </div>
                    <input v-model.number="e.faltaTon" type="range" min="0" max="4500" step="37" class="mt-1.5 w-full accent-[#276ef1]" />
                  </div>
                </div>
              </div>
            </div>

            <!-- Resultado calculado -->
            <div class="flex flex-col justify-between rounded-[28px] bg-white p-7 md:p-8 lg:col-span-7">
              <div>
                <div class="flex flex-wrap items-baseline justify-between gap-4 border-b border-black/8 pb-5">
                  <div>
                    <p class="text-[13px] font-medium text-[#6e6e73]">Cotas liberadas para distribuição</p>
                    <p class="num mt-1 font-display text-[44px] leading-none font-semibold tracking-[-0.02em]">
                      {{ resultadoCotas.cotasDoDia }}
                      <span class="text-[19px] font-normal text-[#6e6e73]">viagens de 37 t</span>
                    </p>
                  </div>
                  <div class="text-right">
                    <p class="text-[13px] text-[#6e6e73]">Demanda total no navio</p>
                    <p class="num font-mono text-[17px] font-semibold text-[#1d1d1f]">{{ resultadoCotas.somaSaldos }} caminhões</p>
                  </div>
                </div>

                <div class="mt-6 space-y-5">
                  <div v-for="it in resultadoCotas.itens" :key="it.nome" class="space-y-2">
                    <div class="flex items-baseline justify-between gap-2">
                      <div>
                        <span class="text-[16px] font-semibold text-[#1d1d1f]">{{ it.nome }}</span>
                        <span class="ml-2 text-[13px] text-[#6e6e73]">{{ it.tipo }}</span>
                      </div>
                      <div class="num text-right font-mono text-[14px]">
                        <span class="font-semibold text-[#1d1d1f]">{{ it.cotas }} cotas</span>
                        <span class="ml-1.5 text-[#86868b]">({{ it.pct }}%)</span>
                      </div>
                    </div>

                    <div class="h-3 w-full overflow-hidden rounded-full bg-[#f0f0f2]">
                      <div
                        class="h-full rounded-full transition-[width,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        :style="{
                          width: `${it.pct}%`,
                          background: pausado ? '#e11900' : '#276ef1',
                        }"
                      />
                    </div>
                    <p class="num text-[12px] text-[#86868b]">
                      Saldo: {{ it.faltaTon.toLocaleString('pt-BR') }} t → ceil({{ it.faltaTon }} / 37) = {{ it.saldoCam }} caminhões necessários
                    </p>
                  </div>
                </div>
              </div>

              <p class="mt-8 rounded-2xl bg-[#f5f5f7] px-4 py-3 text-[13px] leading-relaxed text-[#6e6e73]">
                Fórmula aplicada: <code class="font-mono text-[#1d1d1f]">floor(cotasDoDia × saldoEmpresa / somaSaldos)</code>. As sobras de arredondamento vão para o maior saldo, sem ultrapassar o que cada empresa precisa embarcar.
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- 2. Cálculo de rota e hora de saída -->
      <section id="rotas" class="scroll-mt-11 px-4 py-24 md:py-32">
        <div class="mx-auto max-w-[980px]">
          <p class="revela text-[17px] font-semibold text-[#6e6e73]">2 · Roteamento comercial</p>
          <h2 class="revela mt-2 max-w-[740px] text-[36px] leading-[1.08] font-display font-semibold tracking-[-0.015em] md:text-[52px]">
            A janela é às 09h00. Que horas o motorista precisa sair?
          </h2>
          <p class="revela mt-4 max-w-[660px] text-[19px] leading-relaxed text-[#6e6e73]">
            Escolha uma das cinco origens simuladas no estado para ver como a rota de caminhão comercial (57 toneladas, 19,8 metros) define a partida.
          </p>

          <!-- Seletor de cidades -->
          <div class="revela mt-9 flex flex-wrap gap-2">
            <button
              v-for="(o, i) in ORIGENS"
              :key="o.cidade"
              type="button"
              class="rounded-full px-4 py-2 text-[14px] font-medium transition-colors cursor-pointer"
              :class="origemIdx === i ? 'bg-[#1d1d1f] text-white' : 'bg-[#f0f0f2] text-[#1d1d1f]/80 hover:bg-[#e4e4e9]'"
              @click="origemIdx = i"
            >
              {{ o.cidade }}
            </button>
          </div>

          <!-- Painel de decomposição do horário -->
          <div class="revela mt-8 grid gap-5 rounded-[28px] bg-[#f5f5f7] p-7 md:grid-cols-4 md:p-10">
            <div class="rounded-2xl bg-white p-6">
              <p class="text-[13px] font-medium text-[#6e6e73]">Saída recomendada</p>
              <p class="num mt-2 font-display text-[42px] leading-none font-semibold text-[#05944f]">{{ origemAtual.horaSaida }}</p>
              <p class="mt-2 text-[13px] text-[#6e6e73]">Inclui 15 min de margem</p>
            </div>
            <div class="rounded-2xl bg-white p-6">
              <p class="text-[13px] font-medium text-[#6e6e73]">Distância até o pátio</p>
              <p class="num mt-2 font-display text-[34px] leading-none font-semibold text-[#1d1d1f]">{{ origemAtual.km }}</p>
              <p class="mt-2 text-[13px] text-[#6e6e73]">Via corredor BR-280</p>
            </div>
            <div class="rounded-2xl bg-white p-6">
              <p class="text-[13px] font-medium text-[#6e6e73]">Tempo com trânsito</p>
              <p class="num mt-2 font-display text-[34px] leading-none font-semibold text-[#276ef1]">{{ origemAtual.totalMin }} min</p>
              <p class="mt-2 text-[13px] text-[#6e6e73]">+{{ origemAtual.atrasoBr280 }} min retidos na BR-280</p>
            </div>
            <div class="rounded-2xl bg-white p-6">
              <p class="text-[13px] font-medium text-[#6e6e73]">Janela garantida</p>
              <p class="num mt-2 font-display text-[34px] leading-none font-semibold text-[#1d1d1f]">09h–10h</p>
              <p class="mt-2 text-[13px] text-[#6e6e73]">Check-in por cerca de 2 km</p>
            </div>
          </div>
        </div>
      </section>

      <!-- 3. Contingência, tolerância e pool (seção escura) -->
      <section id="recalculo" class="scroll-mt-11 bg-black px-4 py-24 text-[#f5f5f7] md:py-32">
        <div class="mx-auto max-w-[980px]">
          <p class="revela text-[17px] font-semibold text-[#86868b]">3 · Resiliência operacional</p>
          <h2 class="revela mt-2 max-w-[720px] text-[36px] leading-[1.08] font-display font-semibold tracking-[-0.015em] md:text-[52px]">
            Imprevistos acontecem. A fila se recompõe sozinha.
          </h2>

          <div class="mt-14 grid gap-10 border-t border-white/15 pt-12 md:grid-cols-3">
            <div class="revela">
              <p class="num font-display text-[40px] leading-none font-semibold text-[#f5f5f7]">15 min</p>
              <h3 class="mt-3 text-[19px] font-semibold text-[#f5f5f7]">Recálculo antes de sair</h3>
              <p class="mt-2 text-[15px] leading-relaxed text-[#86868b]">
                Enquanto o caminhão aguarda na origem, o sistema reconsulta o trânsito a cada 15 minutos. Se a viagem ficar mais de 5 minutos mais longa, antecipa o aviso de partida.
              </p>
            </div>
            <div class="revela">
              <p class="num font-display text-[40px] leading-none font-semibold text-[#f5f5f7]">60 min</p>
              <h3 class="mt-3 text-[19px] font-semibold text-[#f5f5f7]">Tolerância e repasse</h3>
              <p class="mt-2 text-[15px] leading-relaxed text-[#86868b]">
                Se um caminhão atrasar além de 60 minutos após sua janela, perde a vaga e a cota passa automaticamente ao próximo caminhão da mesma empresa.
              </p>
            </div>
            <div class="revela">
              <p class="num font-display text-[40px] leading-none font-semibold text-[#f5f5f7]">1 hora</p>
              <h3 class="mt-3 text-[19px] font-semibold text-[#f5f5f7]">Devolução ao Pool</h3>
              <p class="mt-2 text-[15px] leading-relaxed text-[#86868b]">
                Cota não atribuída por uma empresa até 1 hora antes da janela retorna ao Pool e é redistribuída para quem ainda tem carga pendente no mesmo navio.
              </p>
            </div>
          </div>

          <div class="revela mt-16 border-t border-white/15 pt-14 text-center">
            <p class="text-[21px] font-semibold text-[#f5f5f7]">Quer ver quem opera cada etapa na prática?</p>
            <div class="mt-6 flex flex-wrap items-center justify-center gap-6">
              <Botao to="/perfis" texto="Conhecer os perfis" claro />
            </div>
          </div>
        </div>
      </section>
    </main>

    <FooterSite />
  </div>
</template>
