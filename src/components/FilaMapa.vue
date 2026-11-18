<script setup lang="ts">
import Icone from './Icone.vue'
// Estado da fila no mapa (Porto vê todos; Terminal vê só os caminhões dele). Filtros: transportadora,
// primeiros N da fila, etapa e placa. Só os caminhões filtrados aparecem no mapa e na lista.
import { AmbientLight, DirectionalLight, LightingEffect, type PickingInfo } from '@deck.gl/core'
import { PathLayer, ScatterplotLayer } from '@deck.gl/layers'
import type { MapboxOverlay } from '@deck.gl/mapbox'
import type * as maplibregl from 'maplibre-gl'
import { storeToRefs } from 'pinia'
import { computed, ref, shallowRef, watch, watchEffect } from 'vue'
import type { Caminhao, LngLat } from '../api'
import { api } from '../api'
import { chaveIds, COR_SEM_TRANSPORTADORA, coresDasTransportadoras, ETAPAS, hora, type LugarNaFila, ordemDaFila, resumo, rgba, STATUS } from '../status'
import { useSessao } from '../stores/sessao'
import { useOperacao } from '../stores/operacao'
import { camadasDosLocais, chaveDosLocais, marcadoresDaOperacao } from '../marcadores'
import { camadasDosCaminhoes } from '../caminhao3d'
import { usarMovimento } from '../movimento'
import MapaBase from './MapaBase.vue'

const props = defineProps<{ terminalId?: number | null; titulo: string }>()

const op = useOperacao()
const { estado } = storeToRefs(op)
// caminhões andam pela estrada quadro a quadro (movimento.ts)
const zoom = ref(8.5)
const movimento = usarMovimento(estado, zoom)

const CENTRO: LngLat = [-48.745, -26.272]
const LUZES = new LightingEffect({
  ambiente: new AmbientLight({ color: [255, 255, 255], intensity: 1.6 }),
  sol: new DirectionalLight({ color: [255, 250, 240], intensity: 2.4, direction: [1, 1, -2] }),
})
const LIMITES = [null, 10, 50, 100] as const

// ---------- Filtros ----------
const busca = ref('')
const limite = ref<(typeof LIMITES)[number]>(null)
const transportadoras = ref<Set<number>>(new Set()) // vazio = todas
const etapas = ref<Set<string>>(new Set()) // vazio = todas
const selecionado = ref<number | null>(null)

/** Novo conjunto com `v` ligado/desligado (conjunto novo para o computed perceber a troca). */
function alternado<T>(conjunto: Set<T>, v: T) {
  const s = new Set(conjunto)
  if (s.has(v)) s.delete(v)
  else s.add(v)
  return s
}
function limpar() {
  busca.value = ''
  limite.value = null
  transportadoras.value = new Set()
  etapas.value = new Set()
}

const nomeTransportadora = computed(() => new Map(estado.value?.transportadoras.map((t) => [t.id, t.nome]) ?? []))

const escopo = computed(() => (estado.value?.caminhoes ?? []).filter((c) => props.terminalId == null || c.terminalId === props.terminalId))
/** Fila do escopo por viagem (cota): no carrossel o caminhão aparece em mais de um lugar. Posição = da fila inteira. */
const fila = computed(() => ordemDaFila(escopo.value).map((l, i) => ({ ...l, numero: i + 1 })))
// Quem já fez a última viagem e volta para a garagem não está mais na fila, mas continua no mapa (e na lista, no fim)
const voltandoParaGaragem = computed(() => escopo.value.filter((c) => c.status === 'retornando' && !c.cotas.some((x) => x.status === 'atribuida')))
type Lugar = LugarNaFila & { numero: number | null }
const posicoes = computed(() => {
  const m = new Map<number, number[]>()
  for (const l of fila.value) m.set(l.c.id, [...(m.get(l.c.id) ?? []), l.numero])
  return m
})

const filtrados = computed<Lugar[]>(() => {
  const termo = busca.value.trim().toUpperCase()
  const statusEtapa = new Set(ETAPAS.filter((e) => etapas.value.has(e.id)).flatMap((e) => e.status as readonly string[]))
  const passa = (c: Caminhao) =>
    (!transportadoras.value.size || (c.transportadoraId !== null && transportadoras.value.has(c.transportadoraId))) &&
    (!etapas.value.size || statusEtapa.has(c.status)) &&
    (!termo || c.placa.includes(termo))
  const r: Lugar[] = fila.value.filter((l) => passa(l.c))
  const lista = limite.value ? r.slice(0, limite.value) : r
  if (limite.value) return lista
  return [...lista, ...voltandoParaGaragem.value.filter(passa).map((c) => ({ c, janela: null, viagem: c.cotas.length, viagens: c.cotas.length, atual: true, numero: null }))]
})

/** Caminhões dos lugares filtrados, um de cada, sempre na ordem do id (a animação do deck.gl segue o índice). */
const noMapa = computed(() => [...new Map(filtrados.value.map((l) => [l.c.id, l.c])).values()].sort((a, b) => a.id - b.id))
// Mudou o conjunto de caminhões desenhados (filtro, dia recomeçado): camada nova, sem deslizar um caminhão até o lugar de outro
const geracao = computed(() => chaveIds(noMapa.value.map((c) => c.id)))

const contagem = computed(() => {
  const m = new Map<string, number>()
  for (const c of noMapa.value) m.set(c.status, (m.get(c.status) ?? 0) + 1)
  return [...m].map(([s, n]) => ({ ...STATUS[s as Caminhao['status']], n }))
})

const caminhaoAberto = computed(() => noMapa.value.find((c) => c.id === selecionado.value) ?? null)
const lugaresDoAberto = computed(() => (caminhaoAberto.value ? (posicoes.value.get(caminhaoAberto.value.id) ?? []) : []))

// Carrossel: o porto liga/desliga por caminhão (vale a partir das próximas cotas geradas)
const sessao = useSessao()
const trocandoCarrossel = ref(false)
async function alternarCarrossel(c: Caminhao) {
  trocandoCarrossel.value = true
  try {
    await api.put(`/caminhoes/${c.id}/carrossel`, { carrossel: !c.carrossel })
    await op.carregar()
  } finally {
    trocandoCarrossel.value = false
  }
}
const descricaoLugar = (l: Lugar) => (l.atual ? resumo(l.c, estado.value?.relogio.agora) : `Próxima viagem · janela das ${hora(l.janela)}`)

// ---------- Mapa ----------
let mapa: maplibregl.Map | null = null
let overlay: MapboxOverlay | null = null
const pronto = ref(false)
const mostrarRotas = ref(true)

const cores = computed(() => coresDasTransportadoras(estado.value?.transportadoras ?? []))
const corDe = (c: Caminhao) => cores.value.get(c.transportadoraId ?? -1) ?? COR_SEM_TRANSPORTADORA

const camadas = computed(() => {
  const e = estado.value
  if (!e) return []
  const cams = noMapa.value
  const g = geracao.value
  const q = movimento.quadro.value
  const sel = caminhaoAberto.value
  const out = []
  if (mostrarRotas.value) {
    // As rotas que as transportadoras filtradas fazem hoje (de todos os caminhões no mapa, saindo ou não), na cor de cada uma
    const linhas = [...new Map(cams.filter((c) => c.rota).map((c) => [c.rota!.linha, c])).values()]
    out.push(
      new PathLayer<Caminhao>({
        id: 'fila-rotas',
        data: linhas,
        getPath: (c) => e.linhas[c.rota!.linha],
        getColor: (c) => rgba(corDe(c), 190),
        updateTriggers: { getColor: cores.value },
        getWidth: 3,
        widthUnits: 'pixels',
        capRounded: true,
        jointRounded: true,
      }),
    )
  }
  if (sel?.rota) {
    out.push(
      new PathLayer<Caminhao>({ id: 'fila-rota-sel', data: [sel], getPath: (c) => e.linhas[c.rota!.linha], getColor: [0, 0, 0, 220], getWidth: 6, widthUnits: 'pixels', capRounded: true }),
    )
  }
  out.push(
    ...camadasDosLocais(e, 'fila', zoom.value),
    // disco só de perto, tamanho pelo zoom e (teste) baú na cor da transportadora: caminhao3d.ts
    ...camadasDosCaminhoes({
      prefixo: 'fila',
      cams,
      geracao: g,
      quadro: q,
      zoom: zoom.value,
      onde: movimento.onde,
      escala: movimento.escala,
      rumo: (c) => movimento.onde(c).rumo ?? c.heading,
      corDaTransportadora: corDe,
      selecionado: selecionado.value,
      pickable: true,
    }),
  )
  return out
})

watchEffect(() => {
  if (pronto.value && overlay) overlay.setProps({ layers: camadas.value })
})

function enquadrar(cams: Caminhao[] = noMapa.value, duracao = 900) {
  const e = estado.value
  if (!mapa || !e) return
  const pts: LngLat[] = cams.length ? cams.map((c) => [c.lng, c.lat]) : [...e.empresas.map((x): LngLat => [x.lng, x.lat]), ...e.triagens.map((t): LngLat => [t.lng, t.lat])]
  const lngs = pts.map((p) => p[0])
  const lats = pts.map((p) => p[1])
  if (pts.length === 1) {
    mapa.flyTo({ center: pts[0], zoom: 13, duration: duracao })
    return
  }
  mapa.fitBounds(
    [
      [Math.min(...lngs), Math.min(...lats)],
      [Math.max(...lngs), Math.max(...lats)],
    ],
    // espaço à esquerda para o painel de filtros (412 px), só quando sobra mapa ao lado dele
    { padding: 60, maxZoom: 13, pitch: 45, duration: duracao }, // inclinado, não de cima
  )
}

// Mudou o filtro: o mapa enquadra o que sobrou (não segue cada passo da simulação, só a troca de filtro)
watch([busca, limite, transportadoras, etapas], () => {
  selecionado.value = null
  enquadrar()
})

// Seguir: a câmera voa até o caminhão e depois anda junto com ele (quadro a quadro, pela mesma posição desenhada).
// Arrastar o mapa, fechar o cartão ou o botão "Parar de seguir" soltam a câmera.
const seguindo = ref<number | null>(null)
let voando = false
function seguir(c: Caminhao) {
  if (!mapa) return
  selecionado.value = c.id
  seguindo.value = c.id
  voando = true
  mapa.flyTo({ center: movimento.onde(c).pos, zoom: Math.max(mapa.getZoom(), 13.5), duration: 900 })
  mapa.once('moveend', () => (voando = false))
}
const pararDeSeguir = () => (seguindo.value = null)
watch(movimento.quadro, () => {
  if (seguindo.value === null || voando || !mapa) return
  const c = estado.value?.caminhoes.find((x) => x.id === seguindo.value)
  if (!c) return pararDeSeguir()
  mapa.jumpTo({ center: movimento.onde(c).pos })
})
watch(selecionado, (id) => id !== seguindo.value && pararDeSeguir())

function abrir(c: Caminhao) {
  seguir(c)
}

function aoClicar(info: PickingInfo) {
  const c = info.object as Caminhao | undefined
  if (c && 'placa' in c) {
    selecionado.value = c.id
    document.querySelector(`[data-caminhao="${c.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  } else selecionado.value = null
}

const primeira = shallowRef(true)
watch([pronto, () => !!estado.value], ([ok, tem]) => {
  if (ok && tem && primeira.value) {
    primeira.value = false
    enquadrar(noMapa.value, 0)
  }
})

// Ícones de porto, terminais, triagens e transportadoras (recriados quando algum local muda)
let marcadores: ReturnType<typeof marcadoresDaOperacao> | null = null
watch(
  () => [pronto.value, estado.value && chaveDosLocais(estado.value)],
  () => {
    if (!pronto.value || !mapa || !estado.value) return
    marcadores?.remover()
    marcadores = marcadoresDaOperacao(mapa, estado.value, { porto: true, terminal: true, triagem: true, transportadora: true })
  },
)
watch(
  () => estado.value?.terminais.map((t) => t.status).join(),
  () => estado.value?.terminais.forEach((t) => marcadores?.terminais.get(t.id)?.classList.toggle('pausado', t.status === 'pausado')),
)

function aoFicarPronto(m: maplibregl.Map, o: MapboxOverlay) {
  mapa = m
  overlay = o
  m.on('dragstart', pararDeSeguir) // a pessoa mexeu no mapa: solta a câmera
  overlay.setProps({
    effects: [LUZES],
    onClick: aoClicar,
    getCursor: ({ isHovering, isDragging }) => (isDragging ? 'grabbing' : isHovering ? 'pointer' : 'grab'),
  })
  const aoZoom = () => {
    zoom.value = m.getZoom()
    m.getContainer().classList.toggle('zoom-regional', m.getZoom() < 10)
    m.getContainer().classList.toggle('zoom-longe', m.getZoom() < 8.8)
  }
  m.on('zoom', aoZoom)
  aoZoom()
  pronto.value = true
}
</script>

<template>
  <!-- Como Locais: coluna lisa à esquerda (junto da navegação lateral), sem cartão flutuante; o mapa à direita -->
  <div class="flex h-full flex-col gap-4 md:flex-row">
    <!-- Filtros e lista da fila -->
    <aside class="flex max-h-[80vh] w-full shrink-0 flex-col overflow-hidden md:max-h-none md:w-[360px] lg:w-[400px]" aria-label="Filtros da fila">
      <div class="flex flex-col gap-4 border-b border-borda pb-4">
        <div class="flex items-start justify-between gap-3">
          <div>
            <slot name="titulo"><h2 class="text-[20px] leading-tight font-bold">{{ titulo }}</h2></slot>
            <p class="num mt-1 text-[13px] text-tinta-2">{{ filtrados.length }} de {{ fila.length }} lugares na fila · {{ noMapa.length }} caminhões no mapa</p>
          </div>
          <button class="opcao" @click="limpar">Limpar</button>
        </div>

        <input v-model="busca" class="campo" type="search" placeholder="Buscar placa" aria-label="Buscar placa" />

        <div>
          <p class="rotulo mb-2">Primeiros da fila</p>
          <div class="flex flex-wrap gap-2">
            <button v-for="l in LIMITES" :key="String(l)" class="opcao" :aria-pressed="limite === l" @click="limite = l">
              {{ l ? `${l} primeiros` : 'Toda a fila' }}
            </button>
          </div>
        </div>

        <div>
          <p class="rotulo mb-2">Transportadora</p>
          <div class="flex flex-wrap gap-2">
            <button class="opcao" :aria-pressed="!transportadoras.size" @click="transportadoras = new Set()">Todas</button>
            <button v-for="t in estado?.transportadoras ?? []" :key="t.id" class="opcao" :aria-pressed="transportadoras.has(t.id)" @click="transportadoras = alternado(transportadoras, t.id)">
              <span class="h-1 w-4 rounded-full" :style="{ background: cores.get(t.id) }" aria-hidden="true" />{{ t.nome }}
            </button>
          </div>
        </div>

        <div>
          <p class="rotulo mb-2">Etapa</p>
          <div class="flex flex-wrap gap-2">
            <button class="opcao" :aria-pressed="!etapas.size" @click="etapas = new Set()">Todas</button>
            <button v-for="e in ETAPAS.filter((x) => x.id !== 'concluido')" :key="e.id" class="opcao" :aria-pressed="etapas.has(e.id)" @click="etapas = alternado(etapas, e.id)">
              {{ e.rotulo }}
            </button>
          </div>
        </div>

        <div v-if="contagem.length" class="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-tinta-2">
          <span v-for="s in contagem" :key="s.rotulo" class="num inline-flex items-center gap-1.5">
            <span class="size-2 rounded-full" :style="{ background: s.cor }" />{{ s.n }} {{ s.rotulo.toLowerCase() }}
          </span>
        </div>
      </div>

      <ol class="sem-barra -mx-2 min-h-0 flex-1 overflow-y-auto pt-2" aria-label="Caminhões na fila">
        <li v-for="l in filtrados" :key="`${l.c.id}-${l.viagem}`" :data-caminhao="l.c.id">
          <button
            class="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-fundo-2"
            :class="{ 'bg-fundo-2': l.c.id === selecionado, 'opacity-60': !l.atual }"
            @click="abrir(l.c)"
          >
            <span class="num w-9 shrink-0 text-right text-[13px] font-bold text-tinta-3">{{ l.numero ? `${l.numero}º` : '—' }}</span>
            <span class="size-2.5 shrink-0 rounded-full" :style="{ background: l.atual ? STATUS[l.c.status].cor : STATUS.liberado.cor }" :title="STATUS[l.c.status].rotulo" />
            <span class="min-w-0 flex-1">
              <span class="flex items-baseline justify-between gap-2">
                <span class="flex items-baseline gap-1.5">
                  <span class="font-mono text-[14px] font-medium">{{ l.c.placa }}</span>
                  <span v-if="l.viagens > 1" class="rounded-full bg-fundo-3 px-1.5 text-[11px] font-medium text-tinta-2" :title="`Carrossel: ${l.viagens} viagens hoje`"><Icone nome="refresh" class="text-[11px]" /> {{ l.viagem }}ª</span>
                </span>
                <span class="truncate text-[12px] text-tinta-3">{{ nomeTransportadora.get(l.c.transportadoraId ?? -1) ?? 'Sem transportadora' }}</span>
              </span>
              <span class="block truncate text-[13px] text-tinta-2">{{ descricaoLugar(l) }}</span>
            </span>
          </button>
        </li>
        <li v-if="!filtrados.length" class="p-6 text-center text-[14px] text-tinta-2">Nenhum caminhão com esses filtros.</li>
      </ol>
    </aside>

    <section class="relative min-h-[60vh] flex-1 overflow-hidden rounded-xl" aria-label="Mapa da fila">
    <MapaBase :centro="CENTRO" :zoom="8.5" @pronto="aoFicarPronto" />

    <!-- Ações do mapa -->
    <div class="absolute top-3 right-3 z-10 flex gap-2">
      <button class="chip-mapa" :aria-pressed="mostrarRotas" @click="mostrarRotas = !mostrarRotas">Rotas</button>
      <button class="chip-mapa" @click="enquadrar()">Enquadrar filtrados</button>
    </div>

    <!-- Caminhão selecionado -->
    <div v-if="caminhaoAberto" class="cartao-flutuante absolute right-3 bottom-12 z-10 w-[300px] p-4 text-[14px]">
      <div class="flex items-start justify-between gap-2">
        <div>
          <p class="font-mono text-[18px] font-bold">{{ caminhaoAberto.placa }}</p>
          <p class="text-tinta-2">
            {{ lugaresDoAberto.length ? `${lugaresDoAberto.map((n) => `${n}º`).join(' e ')} na fila` : 'Fora da fila' }} ·
            {{ nomeTransportadora.get(caminhaoAberto.transportadoraId ?? -1) ?? 'Sem transportadora' }}
          </p>
        </div>
        <button class="opcao w-9 justify-center px-0" aria-label="Fechar" @click="selecionado = null"><Icone nome="cross-small" class="text-[18px]" /></button>
      </div>
      <p class="mt-3 inline-flex items-center gap-2 font-medium">
        <span class="size-2.5 rounded-full" :style="{ background: STATUS[caminhaoAberto.status].cor }" />{{ STATUS[caminhaoAberto.status].rotulo }}
      </p>
      <p class="mt-1 text-tinta-2">{{ resumo(caminhaoAberto, estado?.relogio.agora) }}</p>
      <p class="mt-1 text-tinta-3">Origem: {{ caminhaoAberto.origemNome }}</p>
      <button class="opcao mt-3 w-full justify-center" :aria-pressed="seguindo === caminhaoAberto.id" @click="seguindo === caminhaoAberto.id ? pararDeSeguir() : seguir(caminhaoAberto)">
        {{ seguindo === caminhaoAberto.id ? 'Seguindo · parar' : 'Seguir caminhão' }}
      </button>
      <p v-if="caminhaoAberto.cotas.length > 1" class="num mt-1 text-tinta-3">
        Viagens hoje: {{ caminhaoAberto.cotas.map((x) => `${hora(x.janelaInicio)}${x.status === 'usada' ? ' ✓' : ''}`).join(' · ') }}
      </p>
      <button
        v-if="sessao.usuario?.perfil === 'admin'"
        class="opcao mt-2 w-full justify-center"
        :aria-pressed="caminhaoAberto.carrossel"
        :disabled="trocandoCarrossel"
        title="Várias viagens no dia; vale a partir das próximas cotas geradas"
        @click="alternarCarrossel(caminhaoAberto)"
      >
        <Icone nome="refresh" class="align-middle" /> Carrossel {{ caminhaoAberto.carrossel ? 'ligado' : 'desligado' }}
      </button>
    </div>

    <div v-if="!estado" class="absolute inset-0 z-20 grid place-items-center bg-fundo/80 text-[14px] text-tinta-2">
      {{ op.erro ? `Não deu para carregar a operação: ${op.erro}` : 'Carregando a fila…' }}
    </div>
    </section>
  </div>
</template>
