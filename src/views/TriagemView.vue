<script setup lang="ts">
// Páginas da conta de triagem (a rota escolhe a seção): /triagem mostra quem chegou e quem está a caminho;
// /triagem/vagas mostra o leitor do QR do motorista (entrada na vaga livre) e as vagas (liberar, pausar, indisponível).
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api, type Caminhao, type EstadoVaga } from '../api'
import MapaFoco from '../components/MapaFoco.vue'
import QrLeitor from '../components/QrLeitor.vue'
import { useOperacao } from '../stores/operacao'
import { EM_VIAGEM, hora, minutos, previsaoChegada } from '../status'

const op = useOperacao()
const rota = useRoute()
const secao = computed(() => rota.meta.secao as 'chegando' | 'vagas')

// shortcut: sem login, sem id na URL abre a primeira triagem; com o login, vira a triagem do usuário
const triagem = computed(() => {
  const ts = op.estado?.triagens ?? []
  return ts.find((t) => t.id === Number(rota.query.id)) ?? ts[0]
})
const agora = computed(() => op.estado?.relogio.agora)
const empresa = (id: number) => op.estado?.empresas.find((e) => e.id === id)?.nome ?? ''
const desde = (d: string | null) => (d && agora.value ? minutos(Math.max(0, (+new Date(agora.value) - +new Date(d)) / 60_000)) : '—')

const daTriagem = computed(() => (op.estado?.caminhoes ?? []).filter((c) => c.triagemId === triagem.value?.id))
const porData = (campo: 'horaChegadaPatio' | 'statusDesde') => (a: Caminhao, b: Caminhao) => +new Date(a[campo] ?? 0) - +new Date(b[campo] ?? 0) || a.id - b.id

const emAtendimento = computed(() => daTriagem.value.filter((c) => c.status === 'em_triagem'))
const naFila = computed(() => daTriagem.value.filter((c) => c.status === 'no_patio' && c.progresso >= 1).sort(porData('horaChegadaPatio')))
const chegando = computed(() =>
  daTriagem.value
    .filter((c) => c.status === 'liberado' || EM_VIAGEM.includes(c.status) || (c.status === 'no_patio' && c.progresso < 1))
    .map((c) => ({ c, chegada: previsaoChegada(c, agora.value) }))
    .sort((a, b) => (a.chegada ? +a.chegada : 0) - (b.chegada ? +b.chegada : 0)),
)
const liberados = computed(() => daTriagem.value.filter((c) => ['triado', 'chamado', 'descarregando', 'concluido'].includes(c.status)).length)

type Situacao = 'livre' | 'ocupada' | 'pausada' | 'indisponivel'
const vagas = computed(() =>
  (triagem.value?.vagas ?? []).map((estado, i) => {
    const caminhao = emAtendimento.value.find((c) => c.vagaTriagem === i) ?? null
    const situacao: Situacao = caminhao ? 'ocupada' : estado === 'disponivel' ? 'livre' : estado
    return { i, caminhao, situacao }
  }),
)
const ativas = computed(() => vagas.value.filter((v) => v.situacao === 'livre' || v.situacao === 'ocupada').length)

const SITUACAO: Record<Situacao, { rotulo: string; classe: string }> = {
  livre: { rotulo: 'Livre', classe: 'bg-sucesso-fundo text-sucesso' },
  ocupada: { rotulo: 'Ocupada', classe: 'bg-tinta text-white' },
  pausada: { rotulo: 'Pausada', classe: 'bg-[#fff2d6] text-[#7a5a00]' },
  indisponivel: { rotulo: 'Indisponível', classe: 'bg-perigo-fundo text-perigo' },
}

const enviando = ref<string | null>(null)
const erro = ref<string | null>(null)
async function enviar(chave: string, caminho: string, corpo?: unknown) {
  enviando.value = chave
  erro.value = null
  try {
    await api.post(caminho, corpo)
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    enviando.value = null
  }
}
const liberar = (c: Caminhao) => enviar(`c${c.id}`, `/triagens/${triagem.value!.id}/liberar/${c.id}`)

// Entrada: o QR lido põe o caminhão na primeira vaga livre
const entrada = ref<string | null>(null)
async function ler(codigo: string) {
  entrada.value = null
  erro.value = null
  enviando.value = 'qr'
  try {
    const r = await api.post<{ placa: string; vaga: number }>(`/triagens/${triagem.value!.id}/ler`, { codigo })
    entrada.value = `${r.placa} entrou na vaga ${r.vaga + 1}`
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    enviando.value = null
  }
}
const marcar = (i: number, estado: EstadoVaga) => enviar(`v${i}`, `/triagens/${triagem.value!.id}/vagas/${i}`, { estado })
</script>

<template>
  <!-- Mesmo layout do Mapa da operação: coluna lisa à esquerda e o mapa da triagem ao lado, com cantos arredondados -->
  <div class="sem-barra flex min-h-0 flex-col gap-4 overflow-y-auto p-4 lg:flex-row lg:gap-5 lg:overflow-hidden">
    <aside class="sem-barra flex max-h-full w-full shrink-0 flex-col gap-6 self-start overflow-y-auto bg-fundo lg:w-[440px]">
      <p v-if="op.erro" role="alert" class="rounded-lg bg-perigo-fundo px-4 py-3 text-[14px] text-perigo">Sem conexão com o servidor: {{ op.erro }}</p>
      <p v-else-if="!op.estado" class="text-[14px] text-tinta-3">Carregando a triagem…</p>
      <p v-else-if="!triagem" class="text-[14px] text-tinta-3">Nenhuma triagem cadastrada.</p>

      <template v-else>
        <header>
          <p class="rotulo">{{ triagem.nome }} · agora {{ hora(agora) }}</p>
          <h1 class="mt-1 text-[34px] leading-tight font-bold tracking-tight">{{ secao === 'vagas' ? 'Vagas de atendimento' : 'Triagem' }}</h1>
          <p class="mt-3 text-[18px] leading-snug text-tinta-2">
            {{ secao === 'vagas' ? 'Leia o QR do motorista para ele entrar numa vaga livre e libere quando terminar.' : 'Quem já chegou e aguarda vaga, e quem está a caminho desta triagem.' }}
          </p>
        </header>

        <section class="grid grid-cols-2 gap-3" aria-label="Resumo">
          <div class="rounded-xl bg-fundo-2 p-4">
            <p class="rotulo">Aguardando vaga</p>
            <p class="num text-[28px] font-bold">{{ naFila.length }}</p>
          </div>
          <div class="rounded-xl bg-fundo-2 p-4">
            <p class="rotulo">Em atendimento</p>
            <p class="num text-[28px] font-bold">{{ emAtendimento.length }}<span class="text-[16px] font-medium text-tinta-3"> de {{ ativas }} vagas ativas</span></p>
          </div>
          <div class="rounded-xl bg-fundo-2 p-4">
            <p class="rotulo">A caminho</p>
            <p class="num text-[28px] font-bold">{{ chegando.length }}</p>
          </div>
          <div class="rounded-xl bg-fundo-2 p-4">
            <p class="rotulo">Liberados hoje</p>
            <p class="num text-[28px] font-bold">{{ liberados }}</p>
          </div>
        </section>

        <section v-if="secao === 'vagas'" aria-labelledby="t-vagas">
          <div class="mb-6 rounded-xl bg-fundo-2 p-4">
            <h2 class="mb-1 text-[18px] font-bold">Entrada pelo QR</h2>
            <p class="mb-3 text-[13px] text-tinta-3">Leia o QR do motorista: o caminhão vai para a primeira vaga livre.</p>
            <QrLeitor :ocupado="enviando === 'qr'" @codigo="ler" />
            <p v-if="entrada" role="status" class="mt-3 rounded-lg bg-sucesso-fundo px-4 py-3 text-[14px] font-medium text-sucesso">{{ entrada }}</p>
            <p v-if="erro" role="alert" class="mt-3 rounded-lg bg-perigo-fundo px-4 py-3 text-[14px] text-perigo">{{ erro }}</p>
          </div>
          <h2 id="t-vagas" class="mb-3 text-[18px] font-bold">Vagas</h2>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <article
              v-for="v in vagas"
              :key="v.i"
              class="flex min-h-[230px] flex-col gap-3 rounded-xl bg-fundo p-4"
              :class="v.situacao === 'ocupada' ? 'shadow-flutuante' : 'border border-borda'"
            >
              <div class="flex items-center justify-between gap-3">
                <h3 class="text-[16px] font-bold">Vaga {{ v.i + 1 }}</h3>
                <span class="rounded-full px-2.5 py-1 text-[12px] font-medium" :class="SITUACAO[v.situacao].classe">{{ SITUACAO[v.situacao].rotulo }}</span>
              </div>

              <template v-if="v.caminhao">
                <div class="min-w-0">
                  <p class="font-mono text-[20px] font-bold">{{ v.caminhao.placa }}</p>
                  <p class="truncate text-[14px] text-tinta-2">{{ empresa(v.caminhao.empresaId) }} · {{ v.caminhao.origemNome }}</p>
                </div>
                <dl class="num grid grid-cols-2 gap-2 text-[14px]">
                  <div>
                    <dt class="rotulo">Chegou</dt>
                    <dd>{{ hora(v.caminhao.horaChegadaPatio) }}</dd>
                  </div>
                  <div>
                    <dt class="rotulo">Em atendimento há</dt>
                    <dd>{{ desde(v.caminhao.statusDesde) }}</dd>
                  </div>
                  <div>
                    <dt class="rotulo">Janela</dt>
                    <dd>{{ hora(v.caminhao.cota?.janelaInicio) }}–{{ hora(v.caminhao.cota?.janelaFim) }}</dd>
                  </div>
                </dl>
                <button type="button" class="botao mt-auto h-12 w-full text-[16px]" :disabled="enviando === `c${v.caminhao.id}`" @click="liberar(v.caminhao)">
                  {{ enviando === `c${v.caminhao.id}` ? 'Liberando…' : 'Liberar caminhão' }}
                </button>
              </template>

              <template v-else-if="v.situacao === 'livre'">
                <p class="text-[14px] text-tinta-3">Recebe o próximo motorista que tiver o QR lido.</p>
                <div class="mt-auto grid grid-cols-2 gap-2">
                  <button type="button" class="botao-2" :disabled="enviando === `v${v.i}`" @click="marcar(v.i, 'pausada')">Pausar</button>
                  <button type="button" class="botao-2" :disabled="enviando === `v${v.i}`" @click="marcar(v.i, 'indisponivel')">Indisponível</button>
                </div>
              </template>

              <template v-else-if="v.situacao === 'pausada'">
                <p class="text-[14px] text-tinta-3">Em pausa: não recebe caminhões até retomar.</p>
                <div class="mt-auto grid grid-cols-2 gap-2">
                  <button type="button" class="botao" :disabled="enviando === `v${v.i}`" @click="marcar(v.i, 'disponivel')">Retomar</button>
                  <button type="button" class="botao-2" :disabled="enviando === `v${v.i}`" @click="marcar(v.i, 'indisponivel')">Indisponível</button>
                </div>
              </template>

              <template v-else>
                <p class="text-[14px] text-tinta-3">Com problema ou equipamento parado: não recebe caminhões.</p>
                <button type="button" class="botao mt-auto w-full" :disabled="enviando === `v${v.i}`" @click="marcar(v.i, 'disponivel')">Voltar a funcionar</button>
              </template>
            </article>
          </div>
        </section>

        <section v-else aria-labelledby="t-chegando">
            <h2 id="t-chegando" class="mb-1 text-[18px] font-bold">Chegando</h2>
            <p class="mb-3 text-[13px] text-tinta-3">Primeiro quem já chegou e aguarda vaga (na ordem de chegada), depois quem está a caminho.</p>
            <p v-if="!naFila.length && !chegando.length" class="py-6 text-center text-[14px] text-tinta-3">Nenhum caminhão chegando.</p>
            <ul v-else class="divide-y divide-borda">
              <li v-for="(c, i) in naFila" :key="c.id" class="num flex items-center gap-3 py-2.5 text-[14px]">
                <span class="grid size-7 shrink-0 place-items-center rounded-full bg-tinta text-[13px] font-bold text-white">{{ i + 1 }}</span>
                <span class="font-mono font-bold">{{ c.placa }}</span>
                <span class="min-w-0 flex-1 truncate text-tinta-2">{{ empresa(c.empresaId) }}</span>
                <span class="text-right">
                  <span class="block font-medium">Chegou {{ hora(c.horaChegadaPatio) }}</span>
                  <span class="block text-[12px] text-tinta-3">aguardando vaga há {{ desde(c.horaChegadaPatio) }}</span>
                </span>
              </li>
              <li v-for="{ c, chegada } in chegando" :key="c.id" class="num flex items-center gap-3 py-2.5 text-[14px]">
                <span class="font-mono font-bold">{{ c.placa }}</span>
                <span class="min-w-0 flex-1 truncate text-tinta-2">{{ empresa(c.empresaId) }}</span>
                <span class="text-right">
                  <span class="block">{{ chegada ? `Chega ${hora(chegada)}` : c.status === 'no_patio' ? 'Chegando agora' : '—' }}</span>
                  <span class="block text-[12px] text-tinta-3">
                    {{ c.status === 'liberado' ? `Sai ${hora(c.cota?.horaSaidaSugerida)}` : c.status === 'atrasado' ? 'Atrasado' : 'Na estrada' }} · janela {{ hora(c.cota?.janelaInicio) }}
                  </span>
                </span>
              </li>
            </ul>
          </section>
      </template>
    </aside>

    <MapaFoco v-if="triagem" :mostrar="(c) => c.triagemId === triagem!.id" :centro="[triagem.lng, triagem.lat]" />
  </div>
</template>
