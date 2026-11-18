<script setup lang="ts">
// Porto: onde fica cada coisa. Porto, terminais, triagens e transportadoras no mapa; o porto corrige a localização,
// escolhe a triagem de cada terminal e simula o trajeto de um motorista: origem → triagem → terminal.
import type { Layer } from '@deck.gl/core'
import { PathLayer, ScatterplotLayer } from '@deck.gl/layers'
import type { MapboxOverlay } from '@deck.gl/mapbox'
import * as maplibregl from 'maplibre-gl'
import { storeToRefs } from 'pinia'
import { computed, onMounted, ref, shallowRef, watch, watchEffect } from 'vue'
import { api, type LngLat, type Locais, type Trajeto } from '../../api'
import MapaBase from '../../components/MapaBase.vue'
import { camadasDosLocais, chaveDosLocais, ICONES, LUZES, marcadoresDaOperacao, ROTULO_LOCAL, type TipoLocal } from '../../marcadores'
import { hora, minutos } from '../../status'
import { useOperacao } from '../../stores/operacao'

const op = useOperacao()
const { estado } = storeToRefs(op)

const locais = shallowRef<Locais | null>(null)
const erro = ref('')
const aviso = ref('')
async function carregar() {
  try {
    locais.value = await api.get<Locais>('/locais')
  } catch (e) {
    erro.value = (e as Error).message
  }
}
onMounted(carregar)

// ---------- Mapa ----------
let mapa: maplibregl.Map | null = null
let overlay: MapboxOverlay | null = null
const pronto = ref(false)
const zoom = ref(9.4)
let marcadores: ReturnType<typeof marcadoresDaOperacao> | null = null

watch(
  () => [pronto.value, estado.value && chaveDosLocais(estado.value)],
  () => {
    if (!pronto.value || !mapa || !estado.value) return
    marcadores?.remover()
    marcadores = marcadoresDaOperacao(mapa, estado.value, { porto: true, terminal: true, triagem: true, transportadora: true })
  },
)

// ---------- Modo de clique no mapa: mover um local ou marcar a origem do trajeto ----------
type Alvo = { tipo: Exclude<TipoLocal, 'porto' | 'cliente'>; id: number; nome: string }
const modo = ref<{ tipo: 'mover'; alvo: Alvo } | { tipo: 'origem' } | null>(null)
const novoPonto = ref<{ lat: number; lng: number } | null>(null)
const salvando = ref(false)

function moverNoMapa(alvo: Alvo) {
  modo.value = { tipo: 'mover', alvo }
  novoPonto.value = null
  aviso.value = ''
}
async function salvarPonto() {
  if (modo.value?.tipo !== 'mover' || !novoPonto.value) return
  const { alvo } = modo.value
  salvando.value = true
  try {
    const r = await api.put<{ replanejados: number }>(`/locais/${alvo.tipo}/${alvo.id}`, novoPonto.value)
    aviso.value = `${alvo.nome} mudou de lugar.${r.replanejados ? ' Rotas e horas de saída recalculadas.' : ''}`
    modo.value = null
    novoPonto.value = null
    await Promise.all([carregar(), op.carregar()])
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    salvando.value = false
  }
}
async function trocarTriagem(terminalId: number, triagemId: number) {
  try {
    await api.put(`/locais/terminal/${terminalId}`, { ...pontoDe(terminalId), triagemId })
    aviso.value = 'Triagem do terminal trocada: rotas e horas de saída recalculadas.'
    await Promise.all([carregar(), op.carregar()])
  } catch (e) {
    erro.value = (e as Error).message
  }
}
const pontoDe = (terminalId: number) => {
  const t = locais.value?.terminais.find((x) => x.id === terminalId)
  return t ? { lat: t.lat, lng: t.lng } : {}
}

// ---------- Trajeto: motorista → triagem → terminal ----------
const terminalTrajeto = ref<number | null>(null)
watch(locais, (l) => (terminalTrajeto.value ??= l?.terminais[0]?.id ?? null))
const origem = ref<{ lat: number; lng: number } | null>(null)
const trajeto = shallowRef<Trajeto | null>(null)
const calculando = ref(false)

async function calcularTrajeto() {
  if (!origem.value || !terminalTrajeto.value) return
  calculando.value = true
  erro.value = ''
  try {
    trajeto.value = await api.post<Trajeto>('/rotas/trajeto', { ...origem.value, terminalId: terminalTrajeto.value })
    enquadrar(trajeto.value.trechos.flatMap((t) => t.polyline))
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    calculando.value = false
  }
}
watch(terminalTrajeto, () => origem.value && calcularTrajeto())

function aoClicarMapa(e: maplibregl.MapMouseEvent) {
  const p = { lat: Math.round(e.lngLat.lat * 1e6) / 1e6, lng: Math.round(e.lngLat.lng * 1e6) / 1e6 }
  if (modo.value?.tipo === 'mover') novoPonto.value = p
  else if (modo.value?.tipo === 'origem') {
    origem.value = p
    modo.value = null
    void calcularTrajeto()
  }
}

const COR_TRECHO: Record<string, [number, number, number, number]> = { origem: [39, 110, 241, 230], triagem: [5, 148, 79, 230] }
const camadas = computed(() => {
  const e = estado.value
  if (!e) return []
  const out: Layer[] = [...camadasDosLocais(e, 'locais', zoom.value)]
  if (trajeto.value)
    out.push(
      new PathLayer<Trajeto['trechos'][number]>({
        id: 'trajeto',
        data: trajeto.value.trechos,
        getPath: (t) => t.polyline,
        getColor: (t) => COR_TRECHO[t.de],
        getWidth: 6,
        widthUnits: 'pixels',
        capRounded: true,
        jointRounded: true,
      }),
    )
  const pontos = [
    ...(origem.value ? [{ ...origem.value, cor: [39, 110, 241, 255] }] : []),
    ...(novoPonto.value ? [{ ...novoPonto.value, cor: [0, 0, 0, 255] }] : []),
  ]
  out.push(
    new ScatterplotLayer<{ lat: number; lng: number; cor: number[] }>({
      id: 'pontos',
      data: pontos,
      getPosition: (p) => [p.lng, p.lat],
      getFillColor: (p) => p.cor as [number, number, number, number],
      getRadius: 9,
      radiusUnits: 'pixels',
      stroked: true,
      getLineColor: [255, 255, 255, 255],
      lineWidthUnits: 'pixels',
      getLineWidth: 3,
    }),
  )
  return out
})
watchEffect(() => {
  if (pronto.value && overlay) overlay.setProps({ layers: camadas.value })
})

function enquadrar(pts: LngLat[]) {
  if (!mapa || pts.length < 2) return
  const lngs = pts.map((p) => p[0])
  const lats = pts.map((p) => p[1])
  mapa.fitBounds(
    [
      [Math.min(...lngs), Math.min(...lats)],
      [Math.max(...lngs), Math.max(...lats)],
    ],
    { padding: 70, maxZoom: 14, duration: 900 },
  )
}
function irPara(lat: number | null, lng: number | null) {
  if (lat != null && lng != null) mapa?.flyTo({ center: [lng, lat], zoom: 14, duration: 900 })
}

function aoFicarPronto(m: maplibregl.Map, o: MapboxOverlay) {
  mapa = m
  overlay = o
  overlay.setProps({ effects: [LUZES] }) // modelos 3D do porto/terminais
  m.on('click', aoClicarMapa)
  // aqui todo local aparece em qualquer zoom (sem zoom-regional); de muito longe fica só o ícone
  const aoZoom = () => {
    zoom.value = m.getZoom() // os modelos do porto encolhem para não se cobrir
    m.getContainer().classList.toggle('zoom-longe', m.getZoom() < 8.8)
  }
  m.on('zoom', aoZoom)
  aoZoom()
  pronto.value = true
}
watch(modo, (m) => mapa?.getCanvas().style.setProperty('cursor', m ? 'crosshair' : ''))

const nomeTriagem = computed(() => new Map(locais.value?.triagens.map((t) => [t.id, t.nome]) ?? []))
</script>

<template>
  <div class="flex h-full min-h-[680px] flex-col gap-4 xl:flex-row">
    <!-- Lista -->
    <section class="sem-barra flex w-full shrink-0 flex-col gap-4 overflow-y-auto xl:w-[420px]">
      <header>
        <h1 class="text-[22px] font-bold">Locais</h1>
        <p class="text-[14px] text-tinta-2">Onde fica cada um. As rotas saem daqui: origem → pátio de triagem → terminal.</p>
      </header>

      <p v-if="aviso" class="flex items-center justify-between gap-3 rounded-lg bg-fundo-2 px-4 py-3 text-[14px]" role="status">
        {{ aviso }}<button class="text-tinta-3" aria-label="Fechar aviso" @click="aviso = ''">×</button>
      </p>
      <p v-if="erro" class="rounded-lg bg-perigo-fundo px-4 py-3 text-[14px] text-perigo" role="alert">{{ erro }}</p>

      <!-- Trajeto -->
      <div class="rounded-xl border border-borda p-4">
        <p class="text-[16px] font-bold">Simular trajeto do motorista</p>
        <p class="mt-1 text-[13px] text-tinta-2">Marque de onde ele sai: a rota passa pela triagem do terminal e termina nele.</p>
        <div class="mt-3 flex gap-2">
          <select v-model="terminalTrajeto" class="campo" aria-label="Terminal de destino">
            <option v-for="t in locais?.terminais ?? []" :key="t.id" :value="t.id">{{ t.nome }}</option>
          </select>
          <button class="botao shrink-0" :aria-pressed="modo?.tipo === 'origem'" @click="modo = modo?.tipo === 'origem' ? null : { tipo: 'origem' }">
            {{ modo?.tipo === 'origem' ? 'Clique no mapa…' : origem ? 'Nova origem' : 'Marcar origem' }}
          </button>
        </div>
        <p v-if="calculando" class="mt-3 text-[13px] text-tinta-2">Calculando a rota…</p>
        <ol v-else-if="trajeto" class="mt-3 flex flex-col gap-2 text-[14px]">
          <li class="flex items-center gap-2">
            <span class="size-2.5 rounded-full bg-[#276ef1]" /><span class="flex-1">Origem → {{ trajeto.triagem.nome }}</span>
            <span class="num text-tinta-2">{{ trajeto.trechos[0].distanciaKm.toFixed(1) }} km · {{ minutos(trajeto.trechos[0].tempoMin ?? 0) }}</span>
          </li>
          <li class="flex items-center gap-2">
            <span class="size-2.5 rounded-full bg-sucesso" /><span class="flex-1">Triagem → {{ trajeto.terminal.nome }}</span>
            <span class="num text-tinta-2">{{ trajeto.trechos[1].distanciaKm.toFixed(1) }} km{{ trajeto.trechos[1].tempoMin ? ` · ${minutos(trajeto.trechos[1].tempoMin)}` : '' }}</span>
          </li>
          <li class="num text-[13px] text-tinta-3">
            Saindo às {{ hora(trajeto.saidaSugerida) }}, entra na triagem às {{ hora(trajeto.chegadaTriagem) }} · rotas {{ trajeto.provedor === 'osrm' ? 'OSRM (sem trânsito)' : trajeto.provedor }}
          </li>
        </ol>
      </div>

      <!-- Mover um local -->
      <div v-if="modo?.tipo === 'mover'" class="rounded-xl border-2 border-tinta p-4">
        <p class="font-bold">Mudar {{ modo.alvo.nome }} de lugar</p>
        <p class="mt-1 text-[13px] text-tinta-2">{{ novoPonto ? `Novo ponto: ${novoPonto.lat.toFixed(5)}, ${novoPonto.lng.toFixed(5)}` : 'Clique no mapa no ponto novo.' }}</p>
        <div class="mt-3 flex gap-2">
          <button class="botao" :disabled="!novoPonto || salvando" @click="salvarPonto">{{ salvando ? 'Salvando…' : 'Salvar ponto' }}</button>
          <button class="botao-2" @click="((modo = null), (novoPonto = null))">Cancelar</button>
        </div>
      </div>

      <!-- Porto -->
      <div v-if="locais" class="flex flex-col gap-1">
        <p class="rotulo flex items-center gap-2"><svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path :d="ICONES.porto" /></svg>{{ ROTULO_LOCAL.porto }}</p>
        <button class="linha-local" @click="irPara(locais.porto.lat, locais.porto.lng)">
          <span class="flex-1 font-medium">{{ locais.porto.nome }}</span><span class="text-[12px] text-tinta-3">ponto fixo</span>
        </button>
      </div>

      <!-- Triagens -->
      <div v-if="locais" class="flex flex-col gap-1">
        <p class="rotulo flex items-center gap-2"><svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path :d="ICONES.triagem" /></svg>Pátios de triagem</p>
        <div v-for="t in locais.triagens" :key="t.id" class="linha-local">
          <button class="flex-1 text-left" @click="irPara(t.lat, t.lng)">
            <span class="block font-medium">{{ t.nome }}</span>
            <span class="num block text-[12px] text-tinta-3">cerca de {{ t.raioKm }} km · {{ t.vagasPatio }} vagas · {{ t.terminais }} terminal(is)</span>
          </button>
          <button class="opcao bg-fundo" @click="moverNoMapa({ tipo: 'triagem', id: t.id, nome: t.nome })">Mover</button>
        </div>
        <p v-if="!locais.triagens.length" class="text-[13px] text-tinta-3">Nenhuma triagem. Elas entram quando o porto aprova o cadastro.</p>
      </div>

      <!-- Terminais -->
      <div v-if="locais" class="flex flex-col gap-1">
        <p class="rotulo flex items-center gap-2"><svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path :d="ICONES.terminal" /></svg>Terminais</p>
        <div v-for="t in locais.terminais" :key="t.id" class="linha-local flex-wrap">
          <button class="min-w-[160px] flex-1 text-left" @click="irPara(t.lat, t.lng)">
            <span class="block font-medium">{{ t.nome }}</span>
            <span class="block text-[12px] text-tinta-3">passa por: {{ t.triagemId ? nomeTriagem.get(t.triagemId) : 'sem triagem (direto ao terminal)' }}</span>
          </button>
          <select class="campo h-9 w-[150px]" :value="t.triagemId ?? ''" aria-label="Triagem do terminal" @change="trocarTriagem(t.id, Number(($event.target as HTMLSelectElement).value))">
            <option value="" disabled>Triagem…</option>
            <option v-for="tr in locais.triagens" :key="tr.id" :value="tr.id">{{ tr.nome }}</option>
          </select>
          <button class="opcao bg-fundo" @click="moverNoMapa({ tipo: 'terminal', id: t.id, nome: t.nome })">Mover</button>
        </div>
      </div>

      <!-- Transportadoras -->
      <div v-if="locais" class="flex flex-col gap-1">
        <p class="rotulo flex items-center gap-2"><svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path :d="ICONES.transportadora" /></svg>Transportadoras (garagem)</p>
        <div v-for="t in locais.transportadoras" :key="t.id" class="linha-local">
          <button class="flex-1 text-left" @click="irPara(t.lat, t.lng)">
            <span class="block font-medium">{{ t.nome }}</span>
            <span class="block text-[12px]" :class="t.lat == null ? 'text-perigo' : 'text-tinta-3'">{{ t.lat == null ? 'sem localização: marque no mapa' : t.cidade }}</span>
          </button>
          <button class="opcao bg-fundo" @click="moverNoMapa({ tipo: 'transportadora', id: t.id, nome: t.nome })">{{ t.lat == null ? 'Marcar' : 'Mover' }}</button>
        </div>
      </div>
    </section>

    <!-- Mapa -->
    <section class="relative min-h-[60vh] flex-1 overflow-hidden rounded-xl" aria-label="Mapa dos locais">
      <MapaBase :centro="[-48.7, -26.25]" :zoom="9.4" @pronto="aoFicarPronto" />
      <div v-if="modo" class="cartao-flutuante absolute top-3 left-1/2 z-10 -translate-x-1/2 px-4 py-2 text-[14px] font-medium">
        {{ modo.tipo === 'origem' ? 'Clique no mapa de onde o motorista sai' : `Clique no novo ponto de ${modo.alvo.nome}` }}
      </div>
      <!-- Legenda -->
      <ul class="cartao-flutuante absolute bottom-3 left-3 z-10 flex flex-col gap-1.5 p-3 text-[12px]">
        <li v-for="t in (['porto', 'terminal', 'triagem', 'transportadora'] as const)" :key="t" class="flex items-center gap-2">
          <span :class="`mk-ico mk-ico-${t}`" class="ring-1 ring-borda"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONES[t]" /></svg></span>{{ ROTULO_LOCAL[t] }}
        </li>
        <li class="flex items-center gap-2"><span class="h-1 w-6 rounded bg-[#276ef1]" />Origem → triagem</li>
        <li class="flex items-center gap-2"><span class="h-1 w-6 rounded bg-sucesso" />Triagem → terminal</li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.linha-local {
  display: flex;
  align-items: center;
  gap: 8px;
  border-radius: 8px;
  background: #f6f6f6;
  padding: 10px 12px;
  text-align: left;
  font-size: 14px;
}
.ico {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
