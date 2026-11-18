<script setup lang="ts">
// Página inicial da triagem: quem está sendo atendido (com o botão de liberar), a fila no pátio e quem está chegando.
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, type Caminhao } from '../api'
import { useOperacao } from '../stores/operacao'
import { EM_VIAGEM, hora, minutos, previsaoChegada } from '../status'

const op = useOperacao()
const rota = useRoute()
const router = useRouter()

const triagens = computed(() => op.estado?.triagens ?? [])
// shortcut: sem login, sem id na URL abre a primeira triagem; com o login, vira a triagem do usuário
const triagem = computed(() => triagens.value.find((t) => t.id === Number(rota.params.id)) ?? triagens.value[0])
const agora = computed(() => op.estado?.relogio.agora)
const empresa = (id: number) => op.estado?.empresas.find((e) => e.id === id)?.nome ?? ''
const desde = (d: string | null) => (d && agora.value ? minutos(Math.max(0, (+new Date(agora.value) - +new Date(d)) / 60_000)) : '—')

const daTriagem = computed(() => (op.estado?.caminhoes ?? []).filter((c) => c.triagemId === triagem.value?.id))
const porData = (campo: 'horaChegadaPatio' | 'statusDesde') => (a: Caminhao, b: Caminhao) => +new Date(a[campo] ?? 0) - +new Date(b[campo] ?? 0) || a.id - b.id

const emAtendimento = computed(() => daTriagem.value.filter((c) => c.status === 'em_triagem').sort(porData('statusDesde')))
const vagas = computed(() => Array.from({ length: triagem.value?.atendimentosSimultaneos ?? 0 }, (_, i) => emAtendimento.value[i] ?? null))
const naFila = computed(() => daTriagem.value.filter((c) => c.status === 'no_patio' && c.progresso >= 1).sort(porData('horaChegadaPatio')))
const chegando = computed(() =>
  daTriagem.value
    .filter((c) => c.status === 'liberado' || EM_VIAGEM.includes(c.status) || (c.status === 'no_patio' && c.progresso < 1))
    .map((c) => ({ c, chegada: previsaoChegada(c, agora.value) }))
    .sort((a, b) => (a.chegada ? +a.chegada : 0) - (b.chegada ? +b.chegada : 0)),
)
const liberados = computed(() => daTriagem.value.filter((c) => ['triado', 'chamado', 'descarregando', 'concluido'].includes(c.status)).length)

const liberando = ref<number | null>(null)
const erro = ref<string | null>(null)
async function liberar(c: Caminhao) {
  if (!triagem.value) return
  liberando.value = c.id
  erro.value = null
  try {
    await api.post(`/triagens/${triagem.value.id}/liberar/${c.id}`)
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    liberando.value = null
  }
}
</script>

<template>
  <main class="overflow-y-auto bg-fundo-2">
    <div class="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6">
      <p v-if="op.erro" role="alert" class="rounded-lg bg-perigo-fundo px-4 py-3 text-[14px] text-perigo">Sem conexão com o servidor: {{ op.erro }}</p>
      <p v-else-if="!op.estado" class="text-[14px] text-tinta-3">Carregando a triagem…</p>
      <p v-else-if="!triagem" class="text-[14px] text-tinta-3">Nenhuma triagem cadastrada.</p>

      <template v-else>
        <header class="flex flex-wrap items-end gap-4">
          <div class="min-w-0">
            <p class="rotulo">Triagem</p>
            <h1 class="truncate text-[22px] font-bold">{{ triagem.nome }}</h1>
          </div>
          <label v-if="triagens.length > 1" class="flex items-center gap-2 text-[14px]">
            <span class="rotulo">Trocar</span>
            <select class="campo w-auto" :value="triagem.id" @change="router.push(`/triagem/${($event.target as HTMLSelectElement).value}`)">
              <option v-for="t in triagens" :key="t.id" :value="t.id">{{ t.nome }}</option>
            </select>
          </label>
          <p class="num ml-auto text-[14px] text-tinta-2">Agora {{ hora(agora) }}</p>
        </header>

        <section class="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Resumo">
          <div class="rounded-xl bg-fundo p-4">
            <p class="rotulo">Na fila</p>
            <p class="num text-[28px] font-bold">{{ naFila.length }}</p>
          </div>
          <div class="rounded-xl bg-fundo p-4">
            <p class="rotulo">Em atendimento</p>
            <p class="num text-[28px] font-bold">{{ emAtendimento.length }}<span class="text-[16px] font-medium text-tinta-3"> de {{ triagem.atendimentosSimultaneos }}</span></p>
          </div>
          <div class="rounded-xl bg-fundo p-4">
            <p class="rotulo">Chegando</p>
            <p class="num text-[28px] font-bold">{{ chegando.length }}</p>
          </div>
          <div class="rounded-xl bg-fundo p-4">
            <p class="rotulo">Liberados hoje</p>
            <p class="num text-[28px] font-bold">{{ liberados }}</p>
          </div>
        </section>

        <section aria-labelledby="t-atendimento">
          <h2 id="t-atendimento" class="mb-3 text-[18px] font-bold">Em atendimento</h2>
          <p v-if="erro" role="alert" class="mb-3 rounded-lg bg-perigo-fundo px-4 py-3 text-[14px] text-perigo">{{ erro }}</p>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <template v-for="(c, i) in vagas" :key="c?.id ?? `livre-${i}`">
              <article v-if="c" class="flex flex-col gap-3 rounded-xl bg-fundo p-4 shadow-flutuante">
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0">
                    <p class="font-mono text-[20px] font-bold">{{ c.placa }}</p>
                    <p class="truncate text-[14px] text-tinta-2">{{ empresa(c.empresaId) }} · {{ c.origemNome }}</p>
                  </div>
                  <span class="rotulo shrink-0">Vaga {{ i + 1 }}</span>
                </div>
                <dl class="num grid grid-cols-2 gap-2 text-[14px]">
                  <div>
                    <dt class="rotulo">Chegou</dt>
                    <dd>{{ hora(c.horaChegadaPatio) }}</dd>
                  </div>
                  <div>
                    <dt class="rotulo">Em atendimento há</dt>
                    <dd>{{ desde(c.statusDesde) }}</dd>
                  </div>
                  <div>
                    <dt class="rotulo">Janela</dt>
                    <dd>{{ hora(c.cota?.janelaInicio) }}–{{ hora(c.cota?.janelaFim) }}</dd>
                  </div>
                </dl>
                <button type="button" class="botao h-12 w-full text-[16px]" :disabled="liberando === c.id" @click="liberar(c)">
                  {{ liberando === c.id ? 'Liberando…' : 'Liberar caminhão' }}
                </button>
              </article>
              <article v-else class="grid min-h-[200px] place-items-center rounded-xl border-2 border-dashed border-borda p-4 text-center">
                <div>
                  <p class="text-[16px] font-medium">Vaga {{ i + 1 }} livre</p>
                  <p class="text-[14px] text-tinta-3">{{ naFila.length ? 'O próximo da fila entra em instantes' : 'Ninguém na fila agora' }}</p>
                </div>
              </article>
            </template>
          </div>
        </section>

        <div class="grid gap-6 lg:grid-cols-2">
          <section aria-labelledby="t-fila" class="rounded-xl bg-fundo p-4">
            <h2 id="t-fila" class="mb-1 text-[18px] font-bold">Fila no pátio</h2>
            <p class="mb-3 text-[13px] text-tinta-3">Na ordem de chegada. O primeiro entra quando uma vaga de atendimento libera.</p>
            <p v-if="!naFila.length" class="py-6 text-center text-[14px] text-tinta-3">Ninguém esperando no pátio.</p>
            <ol v-else class="divide-y divide-borda">
              <li v-for="(c, i) in naFila" :key="c.id" class="num flex items-center gap-3 py-2.5 text-[14px]">
                <span class="grid size-7 shrink-0 place-items-center rounded-full bg-fundo-3 text-[13px] font-bold">{{ i + 1 }}</span>
                <span class="font-mono font-bold">{{ c.placa }}</span>
                <span class="min-w-0 flex-1 truncate text-tinta-2">{{ empresa(c.empresaId) }}</span>
                <span class="text-right">
                  <span class="block">Chegou {{ hora(c.horaChegadaPatio) }}</span>
                  <span class="block text-[12px] text-tinta-3">espera {{ desde(c.horaChegadaPatio) }}</span>
                </span>
              </li>
            </ol>
          </section>

          <section aria-labelledby="t-chegando" class="rounded-xl bg-fundo p-4">
            <h2 id="t-chegando" class="mb-1 text-[18px] font-bold">Chegando</h2>
            <p class="mb-3 text-[13px] text-tinta-3">Caminhões com cota para esta triagem que ainda não entraram no pátio.</p>
            <p v-if="!chegando.length" class="py-6 text-center text-[14px] text-tinta-3">Nenhum caminhão a caminho.</p>
            <ul v-else class="divide-y divide-borda">
              <li v-for="{ c, chegada } in chegando" :key="c.id" class="num flex items-center gap-3 py-2.5 text-[14px]">
                <span class="font-mono font-bold">{{ c.placa }}</span>
                <span class="min-w-0 flex-1 truncate text-tinta-2">{{ empresa(c.empresaId) }}</span>
                <span class="text-right">
                  <span class="block">{{ chegada ? `Chega ${hora(chegada)}` : c.status === 'no_patio' ? 'Entrando na cerca' : '—' }}</span>
                  <span class="block text-[12px] text-tinta-3">
                    {{ c.status === 'liberado' ? `Sai ${hora(c.cota?.horaSaidaSugerida)}` : c.status === 'atrasado' ? 'Atrasado' : 'Na estrada' }} · janela {{ hora(c.cota?.janelaInicio) }}
                  </span>
                </span>
              </li>
            </ul>
          </section>
        </div>
      </template>
    </div>
  </main>
</template>
