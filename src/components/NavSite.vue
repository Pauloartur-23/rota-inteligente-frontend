<script setup lang="ts">
// Navegação do site recriando a barra global da apple.com. Medidas e tempos tirados do globalheader.css:
// barra de 44 px; conteúdo até 980 px com 22 px nas laterais; links de 12 px; ao passar o mouse abre o flyout
// com cortina desfocada sobre a página. Cada item leva à sua própria página pública.
import gsap from 'gsap'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { semMovimento } from '../animacoes'

type Grupo = { titulo: string; elevado?: boolean; links: { rotulo: string; href: string }[] }
type Item = {
  rotulo: string
  href: string
  resumo: { tag: string; numero: string; legenda: string }
  grupos: Grupo[]
}

const ITENS: Item[] = [
  {
    rotulo: 'Visão geral',
    href: '/',
    resumo: { tag: 'Porto de SFS', numero: '0 fila', legenda: 'Saída coordenada da origem ao berço.' },
    grupos: [
      {
        titulo: 'Conheça',
        elevado: true,
        links: [
          { rotulo: 'Início', href: '/' },
          { rotulo: 'Como funciona em 4 passos', href: '/#como-funciona' },
          { rotulo: 'Abrir o mapa ao vivo', href: '/mapa' },
        ],
      },
      {
        titulo: 'Páginas do projeto',
        links: [
          { rotulo: 'O problema na BR-280', href: '/problema' },
          { rotulo: 'Motor de cotas e rotas', href: '/como-funciona' },
          { rotulo: 'Perfis da operação', href: '/perfis' },
          { rotulo: 'Painel de transparência', href: '/transparencia' },
        ],
      },
    ],
  },
  {
    rotulo: 'O problema',
    href: '/problema',
    resumo: { tag: 'BR-280 · Pista simples', numero: '~1.100', legenda: 'Caminhões/dia disputando um único acesso.' },
    grupos: [
      {
        titulo: 'Diagnóstico real',
        elevado: true,
        links: [
          { rotulo: 'O gargalo da BR-280', href: '/problema#gargalo' },
          { rotulo: 'Pico horário vs. capacidade', href: '/problema#curva' },
          { rotulo: 'Chuva, safra e navios', href: '/problema#gatilhos' },
        ],
      },
      {
        titulo: 'Referências mundiais',
        links: [
          { rotulo: 'Carga Online (Paranaguá)', href: '/problema#referencias' },
          { rotulo: 'STOP 5.0 (Rosário)', href: '/problema#referencias' },
          { rotulo: 'Cheguei (Rondonópolis)', href: '/problema#referencias' },
          { rotulo: 'Port Botany e Vancouver', href: '/problema#referencias' },
        ],
      },
    ],
  },
  {
    rotulo: 'Como funciona',
    href: '/como-funciona',
    resumo: { tag: 'Algoritmo proporcional', numero: 'ceil(t/37)', legenda: 'Simule a divisão de cotas ao vivo.' },
    grupos: [
      {
        titulo: 'Arquitetura da fila',
        elevado: true,
        links: [
          { rotulo: 'Simulador de cotas ao vivo', href: '/como-funciona#simulador' },
          { rotulo: 'Cálculo de rota com trânsito', href: '/como-funciona#rotas' },
          { rotulo: 'Recálculo por chuva e pool', href: '/como-funciona#recalculo' },
        ],
      },
      {
        titulo: 'Regras operacionais',
        links: [
          { rotulo: 'Janelas de 1 hora', href: '/como-funciona#rotas' },
          { rotulo: 'Cerca virtual de 2 km', href: '/como-funciona#rotas' },
          { rotulo: 'Tolerância de 60 minutos', href: '/como-funciona#recalculo' },
        ],
      },
    ],
  },
  {
    rotulo: 'Para quem',
    href: '/perfis',
    resumo: { tag: 'Ecossistema neutro', numero: '6 atores', legenda: 'Do exportador à cancela da guarita.' },
    grupos: [
      {
        titulo: 'Perfis da plataforma',
        elevado: true,
        links: [
          { rotulo: 'Motorista', href: '/perfis#atores' },
          { rotulo: 'Transportadora', href: '/perfis#atores' },
          { rotulo: 'Exportador e Importador', href: '/perfis#atores' },
          { rotulo: 'Porto e Guarita', href: '/perfis#atores' },
        ],
      },
      {
        titulo: 'Referência rápida',
        links: [
          { rotulo: 'Permissões por perfil', href: '/perfis#matriz' },
          { rotulo: 'Glossário portuário', href: '/perfis#glossario' },
        ],
      },
    ],
  },
  {
    rotulo: 'Transparência',
    href: '/transparencia',
    resumo: { tag: 'Dados abertos', numero: '100%', legenda: 'Cada cota calculada pode ser auditada.' },
    grupos: [
      {
        titulo: 'Governança pública',
        elevado: true,
        links: [
          { rotulo: 'Situação dos terminais', href: '/transparencia#terminais' },
          { rotulo: 'Auditoria passo a passo', href: '/transparencia#auditoria' },
          { rotulo: 'Perguntas frequentes', href: '/transparencia#faq' },
        ],
      },
      {
        titulo: 'Infraestrutura',
        links: [
          { rotulo: 'Modo econômico de API', href: '/transparencia#resiliencia' },
          { rotulo: 'Exportação e importação', href: '/transparencia#faq' },
        ],
      },
    ],
  },
  {
    rotulo: 'Mapa ao vivo',
    href: '/mapa',
    resumo: { tag: 'MapLibre + deck.gl', numero: 'Tempo real', legenda: 'Acompanhe os caminhões 3D na BR-280.' },
    grupos: [
      {
        titulo: 'Operação em tempo real',
        elevado: true,
        links: [{ rotulo: 'Abrir o mapa da operação', href: '/mapa' }],
      },
      {
        titulo: 'Vistas da câmera',
        links: [
          { rotulo: 'Região Norte SC', href: '/mapa' },
          { rotulo: 'Corredor BR-280', href: '/mapa' },
          { rotulo: 'Berços e Pátio SFS', href: '/mapa' },
        ],
      },
    ],
  },
]

const rota = useRoute()
const aberto = ref<number | null>(null)
const menuCelular = ref(false)
let fechar: number | undefined

function abrir(i: number) {
  clearTimeout(fechar)
  aberto.value = i
}
function agendarFechar() {
  clearTimeout(fechar)
  fechar = window.setTimeout(() => (aberto.value = null), 120)
}

const ALTURA_FUNDO = 480
const fundo = ref<HTMLElement>()
const lista = ref<HTMLElement>()
const inicio = ref(22)
const fim = ref(22)
const paineis = ref<HTMLElement[]>([])
const dur = (s: number) => (semMovimento() ? 0 : s)

watch(
  () => rota.fullPath,
  () => {
    aberto.value = null
    menuCelular.value = false
  },
)

watch(aberto, (novo, velho) => {
  if (lista.value) {
    const r = lista.value.getBoundingClientRect()
    inicio.value = r.left
    fim.value = document.documentElement.clientWidth - r.right
  }
  const elNovo = novo === null ? null : paineis.value[novo]
  if (!fundo.value) return
  gsap.killTweensOf(fundo.value)
  const outros = paineis.value.filter((p) => p && p !== elNovo)
  if (!elNovo) {
    gsap.to(outros, { autoAlpha: 0, duration: dur(0.1), overwrite: true })
    gsap.to(fundo.value, { scaleY: 0, duration: dur(0.26), ease: 'power2.inOut', delay: dur(0.1), overwrite: 'auto' })
    return
  }
  const escala = elNovo.offsetHeight / ALTURA_FUNDO
  const fundoVisivel = (gsap.getProperty(fundo.value, 'scaleY') as number) > 0.02
  if (velho === null && !fundoVisivel) {
    gsap.fromTo(fundo.value, { scaleY: 0 }, { scaleY: escala, duration: dur(0.36), ease: 'power3.out', overwrite: 'auto' })
    gsap.set(elNovo, { autoAlpha: 1, y: 0 })
    gsap.fromTo(
      elNovo.querySelectorAll('.anima'),
      { autoAlpha: 0, y: -8 },
      { autoAlpha: 1, y: 0, duration: dur(0.32), ease: 'power2.out', stagger: dur(0.02), delay: dur(0.08), overwrite: 'auto' },
    )
    return
  }
  gsap.to(outros, { autoAlpha: 0, y: -4, duration: dur(0.12), ease: 'power1.in', overwrite: true })
  gsap.set(elNovo.querySelectorAll('.anima'), { autoAlpha: 1, y: 0 })
  gsap.fromTo(elNovo, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: dur(0.2), ease: 'power2.out', delay: dur(0.08), overwrite: 'auto' })
  gsap.to(fundo.value, { scaleY: escala, duration: dur(0.32), ease: 'power3.out', overwrite: 'auto' })
})

const rolou = ref(false)
const aoRolar = () => (rolou.value = window.scrollY > 4)
onMounted(() => {
  aoRolar()
  window.addEventListener('scroll', aoRolar, { passive: true })
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', aoRolar)
  clearTimeout(fechar)
})

const fecharAgora = () => {
  aberto.value = null
  menuCelular.value = false
}
const manterAberto = () => clearTimeout(fechar)
const ehAtiva = (href: string) => rota.path === href
</script>

<template>
  <header class="globalnav" :class="{ rolou, 'com-flyout': aberto !== null || menuCelular }" @mouseleave="agendarFechar" @mouseenter="manterAberto">
    <nav class="conteudo" aria-label="Site">
      <ul ref="lista" class="lista">
        <li class="item mr-auto md:mr-0">
          <!-- O projeto ainda não tem nome nem logo: placeholder até decidirem -->
          <RouterLink to="/" class="link" aria-label="Início" @click="fecharAgora">
            <span class="grid h-[22px] w-11 place-items-center rounded border border-dashed border-black/25 text-[9px] text-black/50">Logo</span>
          </RouterLink>
        </li>
        <li v-for="(it, i) in ITENS" :key="it.rotulo" class="item hidden md:block" @mouseenter="abrir(i)">
          <RouterLink :to="it.href" class="link" :class="{ on: aberto === i, ativa: ehAtiva(it.href) }" @click="fecharAgora">
            {{ it.rotulo }}
          </RouterLink>
        </li>
        <li class="item hidden md:block" @mouseenter="agendarFechar">
          <RouterLink to="/mapa" class="link" title="Ir para a operação" aria-label="Ir para o mapa ao vivo" @click="fecharAgora">
            <svg width="15" height="44" viewBox="0 0 24 24" aria-hidden="true" class="fill-none stroke-current stroke-[1.6]">
              <path d="M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10z" stroke-linecap="round" stroke-linejoin="round" />
              <circle cx="12" cy="11" r="2.2" />
            </svg>
          </RouterLink>
        </li>
        <li class="item md:hidden">
          <button
            type="button"
            class="link cursor-pointer"
            :aria-expanded="menuCelular"
            aria-label="Menu"
            @click="menuCelular = !menuCelular"
          >
            <svg width="17" height="44" viewBox="0 0 24 24" aria-hidden="true" class="fill-none stroke-current stroke-[1.6]">
              <path v-if="!menuCelular" d="M4 9h16M4 15h16" stroke-linecap="round" />
              <path v-else d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
            </svg>
          </button>
        </li>
      </ul>
    </nav>

    <!-- Menu Mobile estilo Apple -->
    <div v-if="menuCelular" class="border-b border-black/10 bg-[#fafafc] px-6 pt-4 pb-8 md:hidden">
      <ul class="space-y-3">
        <li v-for="it in ITENS" :key="it.rotulo">
          <RouterLink
            :to="it.href"
            class="block py-1.5 font-display text-[24px] font-semibold tracking-[-0.01em]"
            :class="ehAtiva(it.href) ? 'text-[#0066cc]' : 'text-[#1d1d1f]'"
            @click="fecharAgora"
          >
            {{ it.rotulo }}
          </RouterLink>
        </li>
      </ul>
    </div>

    <!-- Flyout Desktop: fundo que muda de tamanho e painéis empilhados por cima -->
    <div class="flyout" :aria-hidden="aberto === null">
      <div ref="fundo" class="flyout-fundo" :style="{ height: `${ALTURA_FUNDO}px` }" />
      <div
        v-for="(it, i) in ITENS"
        :key="it.rotulo"
        :ref="(el) => el && (paineis[i] = el as HTMLElement)"
        class="flyout-conteudo"
        :class="aberto === i && 'ativo'"
        :style="{ paddingLeft: `${inicio}px`, paddingRight: `${fim}px` }"
      >
        <div v-for="g in it.grupos" :key="g.titulo" class="grupo" :class="g.elevado && 'elevado'">
          <h2 class="cabecalho anima">{{ g.titulo }}</h2>
          <ul>
            <li v-for="l in g.links" :key="l.rotulo" class="anima">
              <RouterLink :to="l.href" class="sublink" @click="fecharAgora">{{ l.rotulo }}</RouterLink>
            </li>
          </ul>
        </div>

        <!-- Card resumo limpo à direita do flyout -->
        <RouterLink :to="it.href" class="flyout-card anima" @click="fecharAgora">
          <span class="text-[11px] font-semibold text-[#6e6e73]">{{ it.resumo.tag }}</span>
          <span class="num mt-auto font-display text-[34px] leading-none font-semibold tracking-[-0.02em] text-[#1d1d1f]">
            {{ it.resumo.numero }}
          </span>
          <span class="mt-2 text-[13px] leading-snug text-[#6e6e73]">{{ it.resumo.legenda }}</span>
        </RouterLink>
      </div>
    </div>
  </header>
  <!-- Cortina: desfoca a página enquanto o flyout está aberto -->
  <div class="cortina" :class="(aberto !== null || menuCelular) && 'visivel'" aria-hidden="true" @click="fecharAgora" />
</template>

<style scoped>
.globalnav {
  position: sticky;
  top: 0;
  z-index: 40;
  height: 44px;
  font-family: 'SF Pro Text', 'SF Pro Icons', 'Helvetica Neue', Helvetica, Arial, sans-serif;
  background: transparent;
  transition: background 0.32s cubic-bezier(0.4, 0, 0.6, 1);
}
.globalnav.rolou {
  background: rgb(250 250 252 / 0.8);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
}
.globalnav.com-flyout {
  background: #fafafc;
}
.conteudo {
  position: relative;
  z-index: 2;
  max-width: 980px;
  height: 44px;
  margin: 0 auto;
  padding: 0 22px;
}
.lista {
  display: flex;
  height: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}
.item {
  height: 44px;
}
.link {
  display: flex;
  height: 44px;
  align-items: center;
  padding: 0 8px;
  font-size: 12px;
  line-height: 12px;
  letter-spacing: -0.12px;
  color: rgb(0 0 0 / 0.76);
  white-space: nowrap;
  transition: color 0.32s cubic-bezier(0.4, 0, 0.6, 1);
}
.link.ativa {
  color: #000;
  font-weight: 500;
}
.link:hover {
  color: #000;
}

.flyout {
  position: absolute;
  top: 44px;
  left: 0;
  right: 0;
  z-index: 1;
}
@media (max-width: 767px) {
  .flyout {
    display: none;
  }
}
.flyout-fundo {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  background: #fafafc;
  transform: scaleY(0);
  transform-origin: top;
  pointer-events: none;
}
.flyout-conteudo {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  padding: 40px 22px 48px;
  visibility: hidden;
  opacity: 0;
}
.flyout-conteudo:not(.ativo) {
  pointer-events: none;
}
.grupo {
  max-width: 25%;
  padding-inline-end: 44px;
}
.grupo.elevado {
  max-width: 48%;
  padding-inline-end: 72px;
}
.cabecalho {
  margin-bottom: 14px;
  font-size: 12px;
  line-height: 1.33337;
  font-weight: 400;
  letter-spacing: -0.01em;
  color: rgb(110 110 115);
}
.sublink {
  display: inline-block;
  padding: 6px 0;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: #333336;
  transition: color 0.32s cubic-bezier(0.4, 0, 0.6, 1);
}
.elevado .sublink {
  padding: 4px 0;
  font-family: 'SF Pro Display', 'SF Pro Icons', 'Helvetica Neue', Helvetica, Arial, sans-serif;
  font-size: 24px;
  line-height: 1.16667;
  letter-spacing: 0.009em;
  color: #1d1d1f;
}
.sublink:hover {
  color: #000;
}

.globalnav.com-flyout .link:not(.on) {
  color: rgb(0 0 0 / 0.32);
}
.flyout-conteudo:has(.sublink:hover) .sublink:not(:hover),
.flyout-conteudo:has(.sublink:hover) .cabecalho {
  color: rgb(0 0 0 / 0.28);
}
.flyout-conteudo:has(.sublink:hover) .sublink:hover {
  color: #000;
}

.flyout-card {
  display: flex;
  flex: none;
  flex-direction: column;
  width: 230px;
  height: 210px;
  margin-left: auto;
  padding: 20px;
  border-radius: 20px;
  background: #f0f0f3;
  transition: background 0.25s ease;
}
.flyout-card:hover {
  background: #e6e6eb;
}

.cortina {
  position: fixed;
  inset: 0;
  z-index: 39;
  background: rgb(232 232 237 / 0.4);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition:
    opacity 0.32s cubic-bezier(0.4, 0, 0.6, 1) 80ms,
    visibility 0.32s step-end 80ms;
}
.cortina.visivel {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transition:
    opacity 0.32s cubic-bezier(0.4, 0, 0.6, 1) 80ms,
    visibility 0.32s step-start 80ms;
}

@media (prefers-reduced-motion: reduce) {
  .cortina {
    transition-duration: 0.01ms !important;
    transition-delay: 0s !important;
  }
}
</style>
