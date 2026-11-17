<script setup lang="ts">
// Início do site. Textos tirados do docs/PROMPT.md; imagens e vídeo são placeholders tracejados.
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { semMovimento } from '../animacoes'
import NavSite from '../components/NavSite.vue'

gsap.registerPlugin(ScrollTrigger)

const PASSOS = [
  { n: '1', titulo: 'O terminal informa a capacidade real', texto: 'Caminhões por hora, vagas no pátio e navio programado.', imagem: 'Painel do terminal' },
  { n: '2', titulo: 'As cotas são divididas pelo que falta trazer', texto: 'Proporcional ao saldo de cada empresa no navio, não por ordem de cadastro.', imagem: 'Divisão das cotas' },
  { n: '3', titulo: 'Cada caminhão recebe a hora certa de sair', texto: 'Janelas de 1 hora e saída calculada pela rota real, com trânsito.', imagem: 'Tela "Saia às 08:36"' },
  { n: '4', titulo: 'Choveu? Tudo é recalculado na hora', texto: 'O terminal pausa e quem ainda não saiu recebe o novo horário na hora.', imagem: 'Alerta de nova hora de saída' },
]

const PERFIS = [
  { nome: 'Motorista', texto: 'Recebe a hora de sair, a rota e o código da guarita. Espera em casa, não na rodovia.' },
  { nome: 'Cliente', texto: 'Exportadores, importadores e cooperativas veem as cotas recebidas e o saldo no navio.' },
  { nome: 'Transportadora', texto: 'Acompanha a frota em tempo real e organiza quem sai em cada janela.' },
  { nome: 'Porto', texto: 'Controla capacidade, pausas por chuva e o pátio, com o painel de toda a operação.' },
]

const DIFERENCIAIS = [
  { titulo: 'Neutro e multi-terminal', texto: 'Coordena todos os terminais de São Francisco do Sul, não um só.' },
  { titulo: 'Capacidade real, não ordem de chegada', texto: 'A cota segue o espaço no terminal e o saldo de carga de cada empresa.' },
  { titulo: 'Reage a imprevistos', texto: 'Chuva, neblina e navio atrasado recalculam as janelas em tempo real.' },
  { titulo: 'Rota com trânsito', texto: 'A hora de saída vem da rota real até o porto, considerando o trânsito previsto.' },
  { titulo: 'Transparente', texto: 'Painel público e a explicação de como cada cota foi calculada.' },
  { titulo: 'Exportação e importação', texto: 'Funciona para quem chega cheio e para quem chega vazio para buscar.' },
]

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
  <div ref="raiz" class="min-h-full bg-white text-[#1d1d1f]">
    <NavSite />

    <main>
      <!-- Início -->
      <section id="inicio" class="scroll-mt-14 px-4 pt-16 pb-20 text-center md:pt-24">
        <p class="hero-entra text-[17px] font-semibold text-black/55 md:text-[21px]">Rota Inteligente · Porto de São Francisco do Sul</p>
        <h1 class="hero-entra mx-auto mt-3 max-w-[880px] text-[44px] leading-[1.05] font-bold tracking-[-0.015em] md:text-[72px]">
          O caminhão não espera na estrada.
        </h1>
        <p class="hero-entra mx-auto mt-4 max-w-[680px] text-[21px] leading-snug text-black/60 md:text-[28px]">Espera onde está e sai na hora certa.</p>
        <div class="hero-entra mt-8 flex items-center justify-center gap-6">
          <RouterLink to="/mapa" class="rounded-full bg-black px-6 py-3 text-[17px] text-white">Ver o mapa ao vivo</RouterLink>
          <a href="#como-funciona" class="text-[17px] text-[#0066cc] hover:underline">Como funciona ›</a>
        </div>
        <div class="hero-entra placeholder mx-auto mt-14 aspect-[16/8] max-w-[1180px] rounded-[28px]">Vídeo ou imagem do produto: o mapa com os caminhões chegando ao porto</div>
      </section>

      <!-- O problema -->
      <section id="problema" class="scroll-mt-14 bg-black px-4 py-24 text-white">
        <div class="mx-auto max-w-[1024px]">
          <p class="revela text-[21px] font-semibold text-white/60">O problema</p>
          <h2 class="revela mt-2 max-w-[760px] text-[40px] leading-[1.08] font-bold tracking-[-0.01em] md:text-[56px]">A fila aparece na estrada, mas nasce no porto.</h2>
          <p class="revela mt-5 max-w-[680px] text-[19px] leading-relaxed text-white/70 md:text-[21px]">
            O caminhão sai da origem sem saber se o terminal pode recebê-lo. Quando chove ou o navio atrasa, quem já está na estrada fica parado na BR-280.
          </p>
          <div class="mt-14 grid gap-10 md:grid-cols-3">
            <div class="revela">
              <p class="text-[48px] leading-none font-bold">~1.100</p>
              <p class="mt-3 text-[17px] text-white/70">caminhões por dia chegam ao porto, que poderia receber cerca de 1.500.</p>
            </div>
            <div class="revela">
              <p class="text-[48px] leading-none font-bold">1 acesso</p>
              <p class="mt-3 text-[17px] text-white/70">A BR-280 é a única ligação rodoviária ao porto, ainda em pista simples.</p>
            </div>
            <div class="revela">
              <p class="text-[48px] leading-none font-bold">12 dias</p>
              <p class="mt-3 text-[17px] text-white/70">de espera média dos navios de fertilizante, chegando a 17.</p>
            </div>
          </div>
          <p class="revela mt-10 text-[12px] text-white/45">Dados da pesquisa da equipe (docs/PROMPT.md).</p>
        </div>
      </section>

      <!-- Como funciona -->
      <section id="como-funciona" class="scroll-mt-14 bg-[#f5f5f7] px-4 py-24">
        <div class="mx-auto max-w-[1024px]">
          <h2 class="revela text-center text-[40px] leading-[1.08] font-bold tracking-[-0.01em] md:text-[56px]">Uma fila online, por cotas.</h2>
          <p class="revela mx-auto mt-4 max-w-[640px] text-center text-[19px] text-black/60 md:text-[21px]">
            Coordenada de forma neutra para todos os terminais de São Francisco do Sul.
          </p>
          <div class="mt-14 grid gap-5 md:grid-cols-2">
            <article v-for="p in PASSOS" :key="p.n" class="revela overflow-hidden rounded-[28px] bg-white">
              <div class="p-8 pb-6">
                <p class="text-[17px] font-semibold text-black/45">{{ p.n }}</p>
                <h3 class="mt-1 text-[24px] leading-tight font-bold md:text-[28px]">{{ p.titulo }}</h3>
                <p class="mt-2 text-[17px] text-black/60">{{ p.texto }}</p>
              </div>
              <div class="placeholder mx-8 mb-8 aspect-[16/10] rounded-2xl">Imagem: {{ p.imagem }}</div>
            </article>
          </div>
        </div>
      </section>

      <!-- Para quem -->
      <section id="para-quem" class="scroll-mt-14 px-4 py-24">
        <div class="mx-auto max-w-[1024px]">
          <h2 class="revela text-[40px] leading-[1.08] font-bold tracking-[-0.01em] md:text-[56px]">Uma interface para cada um.</h2>
          <p class="revela mt-4 max-w-[640px] text-[19px] text-black/60 md:text-[21px]">Cada perfil entra com o próprio login e vê só o que importa para ele.</p>
          <div class="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <article v-for="p in PERFIS" :key="p.nome" class="revela flex flex-col rounded-[22px] bg-[#f5f5f7] p-6">
              <div class="placeholder mb-5 aspect-square w-16 rounded-2xl text-[10px]">Ícone</div>
              <h3 class="text-[21px] font-bold">{{ p.nome }}</h3>
              <p class="mt-2 flex-1 text-[15px] leading-relaxed text-black/60">{{ p.texto }}</p>
              <p class="mt-5 text-[12px] font-semibold text-black/40">Em breve</p>
            </article>
          </div>
        </div>
      </section>

      <!-- Diferenciais -->
      <section id="diferenciais" class="scroll-mt-14 bg-[#f5f5f7] px-4 py-24">
        <div class="mx-auto max-w-[1024px]">
          <h2 class="revela text-center text-[40px] leading-[1.08] font-bold tracking-[-0.01em] md:text-[56px]">Por que funciona.</h2>
          <div class="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <article v-for="d in DIFERENCIAIS" :key="d.titulo" class="revela rounded-[22px] bg-white p-7">
              <h3 class="text-[19px] font-bold">{{ d.titulo }}</h3>
              <p class="mt-2 text-[15px] leading-relaxed text-black/60">{{ d.texto }}</p>
            </article>
          </div>
          <div class="revela mt-16 grid items-center gap-8 rounded-[28px] bg-white p-8 md:grid-cols-2 md:p-12">
            <div>
              <p class="text-[17px] font-semibold text-black/45">Já deu certo em Paranaguá</p>
              <p class="mt-2 text-[24px] leading-snug font-bold md:text-[28px]">
                Com o Carga Online, o caminhão só sai se houver cota. As filas na BR-277 acabaram em 2011.
              </p>
              <p class="mt-3 text-[15px] text-black/60">Hoje o pátio de Paranaguá recebe mais de 2.500 caminhões por dia, sem fila na rodovia.</p>
            </div>
            <div class="placeholder aspect-[4/3] rounded-2xl">Imagem: referência do Porto de Paranaguá</div>
          </div>
        </div>
      </section>

      <!-- Chamada final -->
      <section class="px-4 py-24 text-center">
        <h2 class="revela mx-auto max-w-[760px] text-[40px] leading-[1.08] font-bold tracking-[-0.01em] md:text-[56px]">Veja a operação ao vivo.</h2>
        <p class="revela mx-auto mt-4 max-w-[560px] text-[19px] text-black/60">Caminhões saindo na hora certa, do interior até o porto, em tempo real.</p>
        <RouterLink to="/mapa" class="revela mt-8 inline-block rounded-full bg-black px-6 py-3 text-[17px] text-white">Abrir o mapa</RouterLink>
      </section>
    </main>

    <footer class="bg-[#f5f5f7] px-4 py-8 text-[12px] text-black/55">
      <div class="mx-auto flex max-w-[1024px] flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-5">
        <p>Protótipo do Hackathon de São Francisco do Sul (SC) · Logística: Rota Inteligente, do porto à rodovia.</p>
        <p class="text-black/40">Links do rodapé: em breve</p>
      </div>
    </footer>
  </div>
</template>

<style scoped>
/* Placeholder de imagem/vídeo: cinza claro, borda tracejada e a descrição do que entra ali */
.placeholder {
  display: grid;
  place-items: center;
  padding: 16px;
  border: 1.5px dashed rgb(0 0 0 / 0.18);
  background: rgb(0 0 0 / 0.03);
  color: rgb(0 0 0 / 0.45);
  font-size: 14px;
  text-align: center;
}
#problema .placeholder {
  border-color: rgb(255 255 255 / 0.25);
  color: rgb(255 255 255 / 0.5);
}
</style>
