<script setup lang="ts">
import { computed } from 'vue'
import { api, type Membro, type Viagem } from '../../api'
import { ETAPAS, STATUS } from '../../status'
import { useSessao } from '../../stores/sessao'
import { useAtualizar } from './atualizar'

// Início da transportadora: números do dia em cards e três gráficos de barras simples.
const sessao = useSessao()
const { dados, erro, carregando } = useAtualizar(
  async () => {
    const [viagens, equipe] = await Promise.all([api.get<Viagem[]>('/transportadora/viagens'), api.get<Membro[]>('/transportadora/equipe')])
    return { viagens, equipe }
  },
  { viagens: [] as Viagem[], equipe: [] as Membro[] },
)

const v = computed(() => dados.value.viagens)
const conta = (f: (x: Viagem) => boolean) => v.value.filter(f).length
const etapaDe = (x: Viagem) => ETAPAS.find((e) => (e.status as readonly string[]).includes(x.status))?.id

const cards = computed(() => [
  { rotulo: 'Viagens hoje', valor: v.value.length },
  { rotulo: 'Na estrada', valor: conta((x) => etapaDe(x) === 'estrada') },
  { rotulo: 'No porto', valor: conta((x) => etapaDe(x) === 'porto') },
  { rotulo: 'Concluídas', valor: conta((x) => x.status === 'concluido') },
  { rotulo: 'Atrasadas ou sem vaga', valor: conta((x) => x.status === 'atrasado' || x.status === 'perdeu_vaga'), alerta: true },
  { rotulo: 'Toneladas', valor: Math.round(v.value.reduce((s, x) => s + x.toneladas, 0)).toLocaleString('pt-BR') },
  { rotulo: 'Motoristas', valor: dados.value.equipe.filter((m) => m.perfil === 'motorista').length },
  { rotulo: 'Operadores', valor: dados.value.equipe.filter((m) => m.perfil === 'operador').length },
])

type Barra = { rotulo: string; valor: number; cor: string }
const porEtapa = computed<Barra[]>(() =>
  ETAPAS.map((e) => ({ rotulo: e.rotulo, valor: conta((x) => etapaDe(x) === e.id), cor: STATUS[e.status[e.status.length - 1]].cor })),
)
const porOperacao = computed<Barra[]>(() => [
  { rotulo: 'Exportação', valor: conta((x) => x.navio?.tipoOperacao === 'exportacao'), cor: '#276ef1' },
  { rotulo: 'Importação', valor: conta((x) => x.navio?.tipoOperacao === 'importacao'), cor: '#ff6937' },
])
const porCliente = computed<Barra[]>(() => {
  const m = new Map<string, number>()
  for (const x of v.value) m.set(x.cliente, (m.get(x.cliente) ?? 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1]).map(([rotulo, valor]) => ({ rotulo, valor, cor: '#000000' }))
})
const graficos = computed(() => [
  { titulo: 'Viagens por etapa', barras: porEtapa.value },
  { titulo: 'Exportação e importação', barras: porOperacao.value },
  { titulo: 'Viagens por cliente', barras: porCliente.value },
])
const largura = (b: Barra, barras: Barra[]) => `${(b.valor / Math.max(1, ...barras.map((x) => x.valor))) * 100}%`
</script>

<template>
  <main class="overflow-y-auto p-4 sm:p-6">
    <div class="mx-auto max-w-6xl">
      <h1 class="text-[24px] font-bold">{{ sessao.usuario?.organizacao?.nome ?? 'Transportadora' }}</h1>
      <p class="mb-4 text-tinta-2">Resumo do dia. Atualiza sozinho a cada 30 segundos.</p>
      <p v-if="erro" role="alert" class="mb-4 text-perigo">{{ erro }}</p>
      <p v-else-if="!carregando && !v.length" class="mb-4">Nenhum caminhão ligado a esta transportadora ainda.</p>

      <section aria-label="Resumo" class="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div v-for="c in cards" :key="c.rotulo" class="rounded-xl bg-fundo-2 p-4">
          <p class="text-[13px] text-tinta-2">{{ c.rotulo }}</p>
          <p class="num text-[28px] font-bold" :class="c.alerta && c.valor ? 'text-perigo' : ''">{{ carregando ? '…' : c.valor }}</p>
        </div>
      </section>

      <section aria-label="Gráficos" class="mt-4 grid gap-3 lg:grid-cols-3">
        <figure v-for="g in graficos" :key="g.titulo" class="rounded-xl bg-fundo-2 p-4">
          <figcaption class="mb-3 font-bold">{{ g.titulo }}</figcaption>
          <p v-if="!g.barras.length" class="text-tinta-2">Sem dados.</p>
          <dl class="grid gap-2">
            <div v-for="b in g.barras" :key="b.rotulo" class="grid grid-cols-[minmax(0,7.5rem)_1fr_2rem] items-center gap-2 text-[13px]">
              <dt class="truncate" :title="b.rotulo">{{ b.rotulo }}</dt>
              <div class="h-3 rounded-full bg-fundo-3" aria-hidden="true">
                <div class="h-3 rounded-full" :style="{ width: largura(b, g.barras), background: b.cor }" />
              </div>
              <dd class="num text-right font-medium">{{ b.valor }}</dd>
            </div>
          </dl>
        </figure>
      </section>
    </div>
  </main>
</template>
