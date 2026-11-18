<script setup lang="ts">
import Icone from '../../components/Icone.vue'
// Uma viagem no mapa (cópia do jeito do Mapa da operação, sem mexer nele): só este caminhão, a rota dele
// (origem → triagem → terminal) e os três pontos. Ao lado, as informações da viagem e a troca de motorista.
import { AmbientLight, DirectionalLight, LightingEffect } from '@deck.gl/core'
import { PathLayer } from '@deck.gl/layers'
import type { MapboxOverlay } from '@deck.gl/mapbox'
import * as maplibregl from 'maplibre-gl'
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, ref, watch, watchEffect } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { api, type Caminhao, type LngLat, type Membro, type Viagem, type Viagens } from '../../api'
import { camadasDosCaminhoes } from '../../caminhao3d'
import MapaBase from '../../components/MapaBase.vue'
import { usarMovimento } from '../../movimento'
import { chaveIds, hora, minutos } from '../../status'
import { useOperacao } from '../../stores/operacao'
import { podeGerir, useSessao } from '../../stores/sessao'
import SeloStatus from './SeloStatus.vue'
import { useAtualizar } from './atualizar'

const id = Number(useRoute().params.id)
const op = useOperacao()
const { estado } = storeToRefs(op)

// Dados da viagem (cliente, navio, motorista) e motoristas para trocar
const { dados, erro, atualizar } = useAtualizar(
  async () => {
    const [v, equipe] = await Promise.all([api.get<Viagens>('/transportadora/viagens'), api.get<Membro[]>('/transportadora/equipe')])
    return { viagem: v.viagens.find((x) => x.id === id) ?? null, motoristas: equipe.filter((m) => m.perfil === 'motorista') }
  },
  { viagem: null as Viagem | null, motoristas: [] as Membro[] },
)
const v = computed(() => dados.value.viagem)
// Estado ao vivo do caminhão (posição e progresso) vem do mapa da operação
const cam = computed(() => estado.value?.caminhoes.find((c) => c.id === id) ?? null)
const terminal = computed(() => estado.value?.terminais.find((t) => t.id === cam.value?.terminalId) ?? null)
const triagem = computed(() => estado.value?.triagens.find((t) => t.id === (cam.value?.triagemId ?? terminal.value?.triagemId)) ?? null)
const ida = computed<LngLat[]>(() => (cam.value?.rota && estado.value ? estado.value.linhas[cam.value.rota.linha] : []))
const fim = computed<LngLat[]>(() => terminal.value?.caminhoTriagem ?? [])
const opLabel = computed(() => (!v.value?.navio ? '—' : v.value.navio.tipoOperacao === 'exportacao' ? 'Exportação' : 'Importação'))

// ---------- Mapa: só esta viagem ----------
const LUZES = new LightingEffect({
  ambiente: new AmbientLight({ color: [255, 255, 255], intensity: 1.6 }),
  sol: new DirectionalLight({ color: [255, 250, 240], intensity: 2.4, direction: [1, 1, -2] }),
})
let mapa: maplibregl.Map | null = null
let overlay: MapboxOverlay | null = null
const pronto = ref(false)
const zoom = ref(8.5)
const movimento = usarMovimento(estado, zoom)
const COR_TRECHO = { verde: [0, 0, 0, 230], amarelo: [255, 192, 67, 240], vermelho: [225, 25, 0, 240] } as const

function camadas() {
  const c = cam.value
  if (!c) return []
  const out = []
  if (ida.value.length)
    out.push(new PathLayer<LngLat[]>({ id: 'viagem-ida', data: [ida.value], getPath: (d) => d, getColor: [0, 0, 0, 220], getWidth: 5, widthUnits: 'pixels', capRounded: true, jointRounded: true }))
  if (fim.value.length)
    out.push(
      new PathLayer<LngLat[]>({ id: 'viagem-fim', data: [fim.value], getPath: (d) => d, getColor: [84, 84, 84, 220], getWidth: 4, widthUnits: 'pixels', capRounded: true, jointRounded: true }),
    )
  const trechos = (c.rota?.trechos ?? []).filter((t) => t.cor !== 'verde').map((t) => ({ path: ida.value.slice(t.i0, t.i1 + 1), cor: t.cor }))
  if (trechos.length)
    out.push(
      new PathLayer<{ path: LngLat[]; cor: keyof typeof COR_TRECHO }>({
        id: 'viagem-transito',
        data: trechos,
        getPath: (d) => d.path,
        getColor: (d) => [...COR_TRECHO[d.cor]],
        getWidth: 7,
        widthUnits: 'pixels',
        capRounded: true,
      }),
    )
  out.push(
    ...camadasDosCaminhoes({
      prefixo: 'viagem',
      cams: [c],
      geracao: chaveIds([c.id]),
      quadro: movimento.quadro.value,
      zoom: zoom.value,
      onde: movimento.onde,
      escala: movimento.escala,
      rumo: (x: Caminhao) => movimento.onde(x).rumo ?? x.heading,
      corDaTransportadora: () => '#000000',
      selecionado: c.id,
    }),
  )
  return out
}
watchEffect(() => {
  if (pronto.value && overlay) overlay.setProps({ layers: camadas() })
})

// Marcadores: origem, triagem e terminal
let marcadores: maplibregl.Marker[] = []
function marcador(lngLat: LngLat, texto: string, classe: string) {
  const el = document.createElement('div')
  el.className = `mk ${classe}`
  el.innerHTML = `<span class="mk-ponto"></span><span class="mk-texto"></span>`
  el.querySelector('.mk-texto')!.textContent = texto
  return new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -8] }).setLngLat(lngLat).addTo(mapa!)
}
let enquadrou = false
function desenharPontos() {
  if (!mapa || !cam.value) return
  marcadores.forEach((m) => m.remove())
  marcadores = []
  if (ida.value.length) marcadores.push(marcador(ida.value[0], `Origem · ${cam.value.origemNome}`, 'mk-terminal'))
  if (triagem.value) marcadores.push(marcador([triagem.value.lng, triagem.value.lat], triagem.value.nome, 'mk-patio'))
  if (terminal.value) marcadores.push(marcador([terminal.value.lng, terminal.value.lat], terminal.value.nome, 'mk-terminal'))
  const pts = [...ida.value, ...fim.value]
  if (!enquadrou && pts.length) {
    enquadrou = true
    const lngs = pts.map((p) => p[0])
    const lats = pts.map((p) => p[1])
    mapa.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: 70, pitch: 40, duration: 0 },
    )
  }
}
watch(() => [pronto.value, cam.value?.id, ida.value.length, terminal.value?.id], desenharPontos)

function aoFicarPronto(m: maplibregl.Map, o: MapboxOverlay) {
  mapa = m
  overlay = o
  overlay.setProps({ effects: [LUZES] })
  const aoZoom = () => (zoom.value = m.getZoom())
  m.on('zoom', aoZoom)
  aoZoom()
  pronto.value = true
}
const centralizar = () => {
  if (mapa && cam.value) mapa.flyTo({ center: movimento.onde(cam.value).pos, zoom: Math.max(zoom.value, 11), duration: 1000 })
}
onBeforeUnmount(() => marcadores.forEach((m) => m.remove()))

// ---------- Motorista ----------
// o operador só põe motorista em viagem sem motorista; trocar ou tirar é da transportadora
const podeMudar = computed(() => podeGerir(useSessao().usuario) || !v.value?.motoristaId)
const escolhido = ref<number | null>(null)
watch(v, (x) => x && (escolhido.value = x.motoristaId), { immediate: true })
const msg = ref('')
async function salvarMotorista() {
  msg.value = ''
  try {
    await api.post(`/transportadora/viagens/${id}/motorista`, { motoristaId: escolhido.value })
    msg.value = 'Motorista atualizado.'
    await atualizar()
  } catch (e) {
    msg.value = (e as Error).message
  }
}

const etapas = computed(() => {
  const x = v.value
  if (!x) return []
  return [
    { rotulo: 'Saída sugerida', hora: x.saidaSugerida, feito: !!x.saidaReal },
    { rotulo: 'Saiu da origem', hora: x.saidaReal, feito: !!x.saidaReal },
    { rotulo: 'Chegou à triagem', hora: x.chegadaPatio, feito: !!x.chegadaPatio },
    { rotulo: 'Concluiu no terminal', hora: x.status === 'concluido' ? x.statusDesde : null, feito: x.status === 'concluido' },
  ]
})
const progresso = computed(() => Math.round((cam.value?.progresso ?? 0) * 100))
</script>

<template>
  <div class="viagem sem-barra">
    <aside class="lado sem-barra" aria-label="Informações da viagem">
      <RouterLink to="/transportadora/viagens" class="tp-link voltar"><Icone nome="arrow-small-left" class="align-middle" /> Importações e exportações</RouterLink>
      <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
      <p v-else-if="!v" class="tp-nota">Carregando a viagem…</p>

      <template v-if="v">
        <header>
          <p class="rotulo">{{ opLabel }} · {{ v.navio?.produto }}</p>
          <h1><span class="tp-mono">{{ v.placa }}</span></h1>
          <SeloStatus :status="v.status" />
        </header>

        <section class="hero">
          <p class="r">{{ v.status === 'concluido' ? 'Concluída às' : v.saidaReal ? 'Chegada prevista' : 'Saída sugerida' }}</p>
          <p class="grande tp-num">{{ hora(v.status === 'concluido' ? v.statusDesde : v.saidaReal ? v.chegadaPrevista : v.saidaSugerida) }}</p>
          <div class="barra" role="progressbar" :aria-valuenow="progresso" aria-valuemin="0" aria-valuemax="100" aria-label="Quanto da rota já foi feito">
            <div :style="{ width: `${progresso}%` }" />
          </div>
          <p class="r">{{ progresso }}% do caminho · {{ v.origem }} → {{ terminal?.nome ?? 'terminal' }}</p>
        </section>

        <dl class="tp-dados">
          <div><dt>Cliente</dt><dd>{{ v.cliente }}</dd></div>
          <div><dt>Navio</dt><dd>{{ v.navio?.nome ?? '—' }}</dd></div>
          <div><dt>Carga</dt><dd class="tp-num">{{ v.toneladas }} t de {{ v.navio?.produto?.toLowerCase() ?? 'carga' }}</dd></div>
          <div><dt>Janela no terminal</dt><dd class="tp-num">{{ v.janelaInicio ? `${hora(v.janelaInicio)}–${hora(v.janelaFim)}` : 'Sem cota hoje' }}</dd></div>
          <div><dt>Triagem</dt><dd>{{ triagem?.nome ?? '—' }}</dd></div>
          <div><dt>Distância</dt><dd class="tp-num">{{ v.distanciaKm ? `${Math.round(v.distanciaKm)} km` : '—' }}<template v-if="v.tempoComTransitoMin"> · {{ minutos(v.tempoComTransitoMin) }}</template></dd></div>
          <div v-if="v.atrasoTransitoMin"><dt>Atraso por trânsito</dt><dd class="tp-num">{{ minutos(v.atrasoTransitoMin) }}</dd></div>
        </dl>

        <section>
          <h2>Etapas</h2>
          <ol class="linha-tempo">
            <li v-for="e in etapas" :key="e.rotulo" :class="{ feito: e.feito }"><strong class="tp-num">{{ hora(e.hora) }}</strong> {{ e.rotulo }}</li>
          </ol>
        </section>

        <p v-if="!podeMudar" class="tp-nota">Motorista: <strong>{{ v.motorista }}</strong>. Só a transportadora troca o motorista de uma viagem.</p>
        <form v-else class="tp-form atribuir" @submit.prevent="salvarMotorista">
          <label class="tp-campo">
            Motorista
            <select v-model="escolhido">
              <option :value="null" :disabled="!podeGerir(useSessao().usuario)">Sem motorista</option>
              <option v-for="m in dados.motoristas" :key="m.id" :value="m.id">{{ m.nome }}{{ m.dados.cnhCategoria ? ` · CNH ${m.dados.cnhCategoria}` : '' }}</option>
            </select>
          </label>
          <button class="tp-botao">Salvar</button>
        </form>
        <p v-if="msg" role="status" class="tp-aviso">{{ msg }}</p>
      </template>
    </aside>

    <section class="mapa" aria-label="Mapa da viagem">
      <MapaBase :centro="[-48.745, -26.272]" :zoom="8.5" @pronto="aoFicarPronto" />
      <button v-if="cam" type="button" class="tp-botao seguir" @click="centralizar">Ver o caminhão</button>
      <div class="legenda">
        <span><i class="l ida" /> Origem → triagem</span>
        <span><i class="l fim" /> Triagem → terminal</span>
      </div>
      <div v-if="!estado" class="carregando"><p class="tp-nota">Carregando o mapa…</p></div>
      <div v-else-if="estado && !cam" class="carregando"><p class="tp-nota">Este caminhão não está mais na operação de hoje.</p></div>
    </section>
  </div>
</template>

<style src="./padrao.css"></style>
<style scoped>
.viagem {
  display: flex;
  min-height: 0;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
  overflow-y: auto;
}
@media (min-width: 1024px) {
  .viagem {
    flex-direction: row;
    gap: 20px;
    overflow: hidden;
  }
}
.lado {
  display: grid;
  align-content: start;
  gap: 18px;
  width: 100%;
  max-height: 100%;
  overflow-y: auto;
  font-size: 14px;
}
@media (min-width: 1024px) {
  .lado {
    width: 400px;
    flex-shrink: 0;
  }
}
.voltar {
  justify-self: start;
}
header {
  display: grid;
  justify-items: start;
  gap: 6px;
}
header h1 {
  margin: 0;
  font-size: 34px;
  line-height: 1.1;
}
.rotulo {
  margin: 0;
  color: var(--color-tinta-2);
}
h2 {
  margin: 0 0 8px;
  font-size: 16px;
}
.hero {
  display: grid;
  gap: 8px;
  padding: 20px;
  border-radius: 16px;
  background: linear-gradient(180deg, #1f1f1f 0%, #000 100%);
  color: #fff;
}
.hero p {
  margin: 0;
}
.hero .r {
  color: #bdbdbd;
  font-size: 13px;
}
.grande {
  font-size: 40px;
  font-weight: 700;
  line-height: 1;
}
.barra {
  height: 6px;
  border-radius: 999px;
  background: rgb(255 255 255 / 0.18);
}
.barra div {
  height: 100%;
  border-radius: 999px;
  background: #fff;
  transition: width 0.6s ease;
}
.linha-tempo {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.linha-tempo li {
  position: relative;
  padding-left: 22px;
  color: var(--color-tinta-3);
}
.linha-tempo li::before {
  content: '';
  position: absolute;
  top: 5px;
  left: 0;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1.5px var(--color-tinta-3);
}
.linha-tempo li.feito {
  color: var(--color-tinta);
}
.linha-tempo li.feito::before {
  background: var(--color-tinta);
  box-shadow: none;
}
.atribuir {
  grid-template-columns: 1fr auto;
}
.mapa {
  position: relative;
  min-height: 60vh;
  flex: 1;
  overflow: hidden;
  border-radius: 12px;
}
@media (min-width: 1024px) {
  .mapa {
    min-height: 0;
  }
}
.seguir {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 5;
}
.legenda {
  position: absolute;
  bottom: 12px;
  left: 12px;
  z-index: 5;
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  padding: 8px 12px;
  border-radius: 12px;
  background: #fff;
  box-shadow: var(--shadow-flutuante);
  font-size: 12px;
}
.legenda span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.l {
  display: inline-block;
  width: 18px;
  border-top: 3px solid #000;
}
.l.fim {
  border-top: 3px solid #545454;
}
.carregando {
  position: absolute;
  inset: 0;
  z-index: 6;
  display: grid;
  place-items: center;
  background: rgb(255 255 255 / 0.8);
}
</style>
