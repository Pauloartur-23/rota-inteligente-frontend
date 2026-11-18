<script setup lang="ts">
// Página dedicada "/perfis": detalha os seis atores da operação portuária, inclui a matriz comparativa de permissões
// (inspirada nas tabelas de comparação da apple.com) e o glossário oficial do projeto.
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { semMovimento, useMedia } from '../animacoes'
import Botao from '../components/Botao.vue'
import FooterSite from '../components/FooterSite.vue'
import InterfaceCarrossel from '../components/InterfaceCarrossel.vue'
import InterfacePainel from '../components/InterfacePainel.vue'
import NavSite from '../components/NavSite.vue'
import type { PerfilId } from '../conteudo'
import VideoLoop from '../components/VideoLoop.vue'

gsap.registerPlugin(ScrollTrigger)

const celular = useMedia('(max-width: 767px)')
const aba = ref(0)

const ABAS: { id: PerfilId; nome: string; resumo: string }[] = [
  { id: 'motorista', nome: 'Motorista', resumo: 'Celular simples, sem cadastro complexo: horário de saída, rota com trânsito e código de 6 dígitos para a guarita.' },
  { id: 'transportadora', nome: 'Transportadora', resumo: 'Visão de toda a frota em deslocamento e reordenação livre da fila interna (FIFO) dentro das cotas recebidas.' },
  { id: 'cliente', nome: 'Exportador / Importador', resumo: 'Acompanha em tempo real o saldo de toneladas embarcado no navio e as cotas liberadas a cada turno.' },
  { id: 'porto', nome: 'Porto e Terminal', resumo: 'Define capacidade real por hora, aciona pausas por chuva e monitora o fluxo regional na BR-280.' },
]

const ATORES = [
  {
    papel: 'Motorista',
    foco: 'Previsibilidade na origem',
    acoes: ['Informa ponto de partida por GPS, mapa ou endereço', 'Recebe "Saia às HH:MM" já com o trânsito da BR-280', 'Apresenta o QR Code de 6 caracteres na guarita'],
  },
  {
    papel: 'Transportadora',
    foco: 'Gestão de frota e fila interna',
    acoes: ['Organiza a ordem FIFO dos próprios caminhões', 'Substitui veículos com imprevisto mecânico sem perder a cota', 'Monitora quem está na origem, a caminho ou no pátio'],
  },
  {
    papel: 'Exportador, Importador e Cooperativa',
    foco: 'Dono da carga no navio',
    acoes: ['Recebe cotas proporcionais ao saldo restante em toneladas', 'Atende operações de chegada cheia (grãos) ou vazia (fertilizantes/aço)', 'Audita o cálculo exato de divisão entre empresas'],
  },
  {
    papel: 'Terminal Portuário',
    foco: 'Ritmo real de descarga e embarque',
    acoes: ['Informa caminhões/hora suportados e vagas de pátio', 'Pausa e retoma a operação em caso de chuva ou neblina', 'Elimina filas na porta sem expor dados comerciais privados'],
  },
  {
    papel: 'Autoridade Portuária (SCPAR)',
    foco: 'Coordenação neutra multi-terminal',
    acoes: ['Cadastra programação de atracação dos navios', 'Enxerga todos os terminais e o corredor da BR-280 integrados', 'Compartilha indicadores públicos com prefeitura e defesa viária'],
  },
  {
    papel: 'Guarita e Pátio de Triagem',
    foco: 'Acesso rápido sem gargalo',
    acoes: ['Check-in automático por cerca virtual (geofence de 2 km)', 'Validação instantânea por código ou leitura de QR Code', 'Chamada ordenada do pátio para a moega ou armazém'],
  },
]

const MATRIZ = [
  { recurso: 'Programação de navios e berços', porto: true, emp: false, transp: false, mot: false, guarita: false },
  { recurso: 'Definir capacidade/h e pausar por chuva', porto: true, emp: false, transp: false, mot: false, guarita: false },
  { recurso: 'Ver saldo no navio e cotas atribuídas', porto: true, emp: true, transp: true, mot: false, guarita: false },
  { recurso: 'Reordenar fila interna de caminhões (FIFO)', porto: false, emp: true, transp: true, mot: false, guarita: false },
  { recurso: 'Receber "Saia às HH:MM" e rota com trânsito', porto: false, emp: false, transp: true, mot: true, guarita: false },
  { recurso: 'Validar QR Code e chamar para descarga', porto: true, emp: false, transp: false, mot: false, guarita: true },
]

const GLOSSARIO = [
  { termo: 'Cota', def: 'O direito de um caminhão (uma viagem de cerca de 37 toneladas) chegar ao porto dentro de uma janela específica.' },
  { termo: 'Janela', def: 'Intervalo de 1 hora para chegada no pátio, limitado pela capacidade física de descarga do terminal.' },
  { termo: 'Saldo', def: 'Quantidade de toneladas que uma empresa ainda precisa entregar (exportação) ou retirar (importação) em determinado navio.' },
  { termo: 'Pool', def: 'Reserva automática para onde voltam as cotas não vinculadas até 1 hora antes da janela, redistribuindo-as sem ociosidade.' },
  { termo: 'Cerca virtual (Geofence)', def: 'Raio geográfico de 2 km ao redor do pátio que registra automaticamente a chegada do caminhão via GPS.' },
  { termo: 'Tolerância', def: 'Margem de 60 minutos após o fim da janela antes que a vaga expire e passe ao próximo veículo da empresa.' },
]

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
      <!-- Cabeçalho + Painel interativo -->
      <section class="px-4 pt-16 pb-20 md:pt-24">
        <div class="mx-auto max-w-[1024px] text-center">
          <p class="entra text-[17px] font-semibold text-[#6e6e73] md:text-[21px]">Para quem</p>
          <h1 class="entra mx-auto mt-3 max-w-[820px] text-[42px] leading-[1.05] font-display font-semibold tracking-[-0.018em] md:text-[68px]">
            Seis papéis conectados em uma única operação.
          </h1>
          <p class="entra mx-auto mt-5 max-w-[660px] text-[19px] leading-relaxed text-[#6e6e73] md:text-[23px]">
            Cada elo da cadeia portuária vê apenas o que precisa para agir rápido, sem expor dados comerciais sensíveis entre concorrentes.
          </p>

          <div class="entra mt-9 flex justify-center">
            <div class="inline-flex max-w-full overflow-x-auto rounded-full bg-[#f0f0f2] p-1" role="tablist" aria-label="Perfis">
              <button
                v-for="(p, i) in ABAS"
                :key="p.id"
                type="button"
                role="tab"
                :aria-selected="aba === i"
                class="shrink-0 rounded-full px-4 py-2 text-[14px] font-medium transition-colors duration-300 cursor-pointer md:px-6 md:text-[16px]"
                :class="aba === i ? 'bg-black text-white' : 'text-black/75 hover:text-black'"
                @click="aba = i"
              >
                {{ p.nome }}
              </button>
            </div>
          </div>

          <p class="mx-auto mt-4 min-h-[3em] max-w-[580px] text-[15px] leading-relaxed text-[#6e6e73]">{{ ABAS[aba].resumo }}</p>

          <InterfaceCarrossel v-if="celular" class="mt-6" :perfil="ABAS[aba].id" />
          <InterfacePainel v-else class="mt-8" :perfil="ABAS[aba].id" />
        </div>
              <div class="entra mx-auto mt-14 aspect-video max-w-[1180px] overflow-hidden rounded-[28px] bg-[#eef0f6] shadow-[0_30px_80px_rgb(20_30_60/0.12)]">
          <VideoLoop nome="abertura-perfis" />
        </div>
      </section>

      <!-- Como funciona desta página (vídeo do Remotion) -->
      <section class="px-4 pb-24 md:pb-32">
        <div class="revela mx-auto aspect-video max-w-[1180px] overflow-hidden rounded-[28px] bg-[#eef0f6]">
          <VideoLoop nome="como-perfis" />
        </div>
      </section>

      <!-- Detalhamento dos 6 atores -->
      <section id="atores" class="scroll-mt-11 bg-[#f5f5f7] px-4 py-24 md:py-32">
        <div class="mx-auto max-w-[980px]">
          <p class="revela text-[17px] font-semibold text-[#6e6e73]">Responsabilidades na cadeia</p>
          <h2 class="revela mt-2 max-w-[700px] text-[36px] leading-[1.08] font-display font-semibold tracking-[-0.015em] md:text-[52px]">
            O que muda na rotina de quem usa.
          </h2>

          <div class="mt-12 grid gap-5 md:grid-cols-2">
            <article v-for="a in ATORES" :key="a.papel" class="revela rounded-[28px] bg-white p-8">
              <p class="text-[13px] font-medium text-[#6e6e73]">{{ a.foco }}</p>
              <h3 class="mt-1 text-[24px] font-semibold text-[#1d1d1f]">{{ a.papel }}</h3>
              <ul class="mt-5 space-y-3 border-t border-black/8 pt-5">
                <li v-for="item in a.acoes" :key="item" class="flex items-start gap-3 text-[15px] leading-snug text-[#424245]">
                  <span class="mt-2 size-1.5 shrink-0 rounded-full bg-[#1d1d1f]" />
                  <span>{{ item }}</span>
                </li>
              </ul>
            </article>
          </div>
        </div>
      </section>

      <!-- Matriz de visibilidade (estilo tabela Apple Compare) -->
      <section id="matriz" class="scroll-mt-11 px-4 py-24 md:py-32">
        <div class="mx-auto max-w-[980px]">
          <p class="revela text-[17px] font-semibold text-[#6e6e73]">Governança de acesso</p>
          <h2 class="revela mt-2 max-w-[680px] text-[36px] leading-[1.08] font-display font-semibold tracking-[-0.015em] md:text-[52px]">
            Quem controla cada etapa.
          </h2>

          <div class="revela mt-12 overflow-x-auto">
            <table class="w-full min-w-[640px] border-collapse text-left">
              <thead>
                <tr class="border-b border-black/15 text-[13px] font-semibold text-[#6e6e73]">
                  <th class="py-4 pr-6">Capacidade da plataforma</th>
                  <th class="px-3 py-4 text-center">Porto</th>
                  <th class="px-3 py-4 text-center">Empresa</th>
                  <th class="px-3 py-4 text-center">Frota</th>
                  <th class="px-3 py-4 text-center">Motorista</th>
                  <th class="px-3 py-4 text-center">Guarita</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-black/10 text-[15px]">
                <tr v-for="m in MATRIZ" :key="m.recurso">
                  <td class="py-4 pr-6 font-medium text-[#1d1d1f]">{{ m.recurso }}</td>
                  <td v-for="(ativo, idx) in [m.porto, m.emp, m.transp, m.mot, m.guarita]" :key="idx" class="px-3 py-4 text-center">
                    <span v-if="ativo" class="inline-block size-2.5 rounded-full bg-[#1d1d1f]" aria-label="Incluído" />
                    <span v-else class="text-[#d2d2d7]" aria-label="Não se aplica">—</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- Glossário oficial -->
      <section id="glossario" class="scroll-mt-11 bg-[#f5f5f7] px-4 py-24 md:py-32">
        <div class="mx-auto max-w-[980px]">
          <p class="revela text-[17px] font-semibold text-[#6e6e73]">Vocabulário da operação</p>
          <h2 class="revela mt-2 text-[36px] leading-[1.08] font-display font-semibold tracking-[-0.015em] md:text-[52px]">
            Glossário portuário.
          </h2>

          <dl class="mt-12 grid gap-x-12 gap-y-10 border-t border-black/10 pt-12 md:grid-cols-2">
            <div v-for="g in GLOSSARIO" :key="g.termo" class="revela">
              <dt class="text-[19px] font-semibold text-[#1d1d1f]">{{ g.termo }}</dt>
              <dd class="mt-2 text-[15px] leading-relaxed text-[#6e6e73]">{{ g.def }}</dd>
            </div>
          </dl>

          <div class="revela mt-20 border-t border-black/10 pt-16 text-center">
            <h2 class="text-[32px] leading-tight font-display font-semibold tracking-[-0.015em] md:text-[44px]">
              Transparência total para a cidade e para o porto.
            </h2>
            <div class="mt-7 flex flex-wrap items-center justify-center gap-6">
              <Botao to="/transparencia" texto="Ver painel de transparência" />
            </div>
          </div>
        </div>
      </section>
    </main>

    <FooterSite />
  </div>
</template>
