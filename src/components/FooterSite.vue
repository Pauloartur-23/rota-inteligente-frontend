<script setup lang="ts">
// Rodapé no estilo do globalfooter da apple.com: caminho (breadcrumb) dinâmico por rota, colunas de links com títulos,
// uma linha de "mais formas", divisória e copyright. Texto de 12 px, fundo #f5f5f7, até 980 px.
import { computed, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

type Link = { rotulo: string; href?: string }
type Grupo = { titulo: string; links: Link[]; texto?: boolean }

const rota = useRoute()
const paginaAtual = computed(() => (rota.path === '/' ? null : (rota.meta.titulo as string | undefined)))

const COLUNAS: Grupo[][] = [
  [
    {
      titulo: 'Páginas',
      links: [
        { rotulo: 'Visão geral', href: '/' },
        { rotulo: 'O problema', href: '/problema' },
        { rotulo: 'Como funciona', href: '/como-funciona' },
        { rotulo: 'Para quem', href: '/perfis' },
        { rotulo: 'Transparência', href: '/transparencia' },
        { rotulo: 'Mapa ao vivo', href: '/mapa' },
      ],
    },
  ],
  [
    {
      titulo: 'Perfis',
      links: [
        { rotulo: 'Motorista', href: '/perfis#atores' },
        { rotulo: 'Transportadora', href: '/perfis#atores' },
        { rotulo: 'Exportador e Importador', href: '/perfis#atores' },
        { rotulo: 'Porto e Guarita', href: '/perfis#atores' },
      ],
    },
    {
      titulo: 'Referência',
      links: [
        { rotulo: 'Matriz de permissões', href: '/perfis#matriz' },
        { rotulo: 'Glossário portuário', href: '/perfis#glossario' },
      ],
    },
  ],
  [
    {
      titulo: 'Operação ao vivo',
      links: [
        { rotulo: 'Abrir o mapa', href: '/mapa' },
        { rotulo: 'Simulador de cotas', href: '/como-funciona#simulador' },
        { rotulo: 'Rota com trânsito', href: '/como-funciona#rotas' },
        { rotulo: 'Situação dos terminais', href: '/transparencia#terminais' },
      ],
    },
  ],
  [
    {
      titulo: 'Pesquisa e base',
      links: [
        { rotulo: 'O gargalo da BR-280', href: '/problema#gargalo' },
        { rotulo: 'Curva horária', href: '/problema#curva' },
        { rotulo: 'Carga Online (Paranaguá)', href: '/problema#referencias' },
        { rotulo: 'Auditoria de cotas', href: '/transparencia#auditoria' },
        { rotulo: 'Perguntas frequentes', href: '/transparencia#faq' },
      ],
    },
  ],
  [
    { titulo: 'Projeto', links: [{ rotulo: 'Hackathon de São Francisco do Sul' }] },
    {
      titulo: 'Equipe',
      texto: true,
      links: ['Filipe Bento', 'Giovana Rosa', 'Henrique Santiago', 'Murilo Jamoski', 'Paulo Artur'].map((rotulo) => ({ rotulo })),
    },
  ],
]

const aberto = ref<string | null>(null)
const alternar = (t: string) => (aberto.value = aberto.value === t ? null : t)
const ano = new Date().getFullYear()
</script>

<template>
  <footer class="bg-[#f5f5f7] px-4 text-[12px] leading-[1.33] text-[#6e6e73]">
    <div class="mx-auto max-w-[980px] pt-5 pb-6">
      <!-- Breadcrumb dinâmico estilo Apple -->
      <nav aria-label="Caminho" class="flex items-center gap-2 border-b border-[#d2d2d7] pb-3 md:border-0 md:pb-0">
        <RouterLink to="/" class="grid h-[18px] w-9 place-items-center rounded border border-dashed border-black/25 text-[8px] text-black/50" aria-label="Início">Logo</RouterLink>
        <svg class="size-2.5 text-[#86868b]" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M3 1.5 6.5 5 3 8.5" fill="none" stroke="currentColor" stroke-width="1.2" />
        </svg>
        <RouterLink v-if="paginaAtual" to="/" class="text-[#424245] hover:underline">Início</RouterLink>
        <span v-else class="text-[#424245]">Início</span>
        <template v-if="paginaAtual">
          <svg class="size-2.5 text-[#86868b]" viewBox="0 0 10 10" aria-hidden="true">
            <path d="M3 1.5 6.5 5 3 8.5" fill="none" stroke="currentColor" stroke-width="1.2" />
          </svg>
          <span class="text-[#1d1d1f] font-medium">{{ paginaAtual }}</span>
        </template>
      </nav>

      <!-- Colunas (desktop) / acordeão (celular) -->
      <div class="grid md:mt-6 md:grid-cols-5 md:gap-5">
        <div v-for="(col, c) in COLUNAS" :key="c" class="md:space-y-6">
          <div v-for="g in col" :key="g.titulo" class="border-b border-[#d2d2d7] md:border-0">
            <h3>
              <button
                type="button"
                class="flex w-full items-center justify-between py-3 text-left font-semibold text-[#1d1d1f] cursor-pointer md:pointer-events-none md:py-0 md:pb-2.5"
                :aria-expanded="aberto === g.titulo"
                @click="alternar(g.titulo)"
              >
                {{ g.titulo }}
                <svg
                  class="size-3 text-[#86868b] transition-transform duration-300 md:hidden"
                  :class="aberto === g.titulo && 'rotate-180'"
                  viewBox="0 0 12 12"
                  aria-hidden="true"
                >
                  <path d="M2 4.5 6 8l4-3.5" fill="none" stroke="currentColor" stroke-width="1.3" />
                </svg>
              </button>
            </h3>
            <ul class="pb-3 pl-3.5 md:block md:p-0" :class="aberto === g.titulo ? 'block' : 'hidden'">
              <li v-for="l in g.links" :key="l.rotulo" class="py-1.5 md:py-0 md:pb-2.5">
                <RouterLink v-if="l.href" :to="l.href" class="link">{{ l.rotulo }}</RouterLink>
                <span v-else :class="g.texto ? 'text-[#424245]' : 'text-[#6e6e73]'">{{ l.rotulo }}</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <!-- Mais formas -->
      <p class="mt-5 md:mt-8">
        Explore o protótipo: <RouterLink to="/mapa" class="text-[#0066cc] underline hover:no-underline">abrir o mapa ao vivo</RouterLink> ou
        <RouterLink to="/como-funciona#simulador" class="text-[#0066cc] underline hover:no-underline">testar o simulador de cotas</RouterLink>.
      </p>

      <!-- Copyright -->
      <div class="mt-4 flex flex-col gap-2 border-t border-[#d2d2d7] pt-3.5 md:flex-row md:items-center md:gap-8">
        <p>Copyright © {{ ano }}. Protótipo do Hackathon de São Francisco do Sul.</p>
        <p class="text-[#424245] md:ml-auto">São Francisco do Sul (SC)</p>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.link {
  color: #424245;
}
.link:hover {
  color: #1d1d1f;
  text-decoration: underline;
}
</style>
