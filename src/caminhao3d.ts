// Camadas dos caminhões (modelo 3D + disco de status), usadas pelo mapa da operação e pela fila.
// - Disco de status: só de perto (zoom >= ZOOM_DISCO); de longe fica só o caminhão.
// - Tamanho: cresce com o zoom (PX_POR_METRO de 3 a 6), para não ficar pequenininho de perto.
// - De longe (zoom < ZOOM_AGRUPAR): caminhões próximos viram um caminhão gigante (maior quanto mais caminhões),
//   com a contagem em cima; ele se divide ao aproximar. Clique aproxima.
// - TESTE: baú (carga) na cor da transportadora. Para desligar, CARGA_NA_COR_DA_TRANSPORTADORA = false.
import type { Layer } from '@deck.gl/core'
import { ScatterplotLayer, TextLayer } from '@deck.gl/layers'
import { ScenegraphLayer } from '@deck.gl/mesh-layers'
import { shallowRef } from 'vue'
import type { Caminhao, LngLat } from './api'
import { rgba, STATUS } from './status'

/** TESTE: pinta o baú do caminhão com a cor da transportadora. false = todos brancos, como antes. */
export const CARGA_NA_COR_DA_TRANSPORTADORA = false

export const MODELO = '/models/caminhao-low-poly.glb'
/** A partir deste zoom aparece o disco colorido do status embaixo do caminhão. */
export const ZOOM_DISCO = 11

/** Pixels por metro do modelo (~15 m de caminhão): 3 de longe (~45 px), crescendo até 6 de perto (zoom 15+). */
export const pxPorMetro = (zoom: number) => Math.min(6, Math.max(3, 3 + ((zoom - 11) * 3) / 4))

// ---------- Agrupamento de longe ----------

/** Abaixo deste zoom, caminhões a menos de ~RAIO_GRUPO_PX uns dos outros na tela viram um grupo. */
// só bem de longe (estado inteiro para cima); de perto da região todos aparecem separados
export const ZOOM_AGRUPAR = 7
const RAIO_GRUPO_PX = 28

export type Grupo = { grupo: true; pos: LngLat; n: number; rumo: number }
/** O objeto clicado é um grupo (a tela aproxima nele em vez de abrir um caminhão). */
export const ehGrupo = (o: unknown): o is Grupo => !!o && typeof o === 'object' && (o as Grupo).grupo === true

/** Tamanho do caminhão gigante: vezes o tamanho de um caminhão, por faixa de quantidade (uma camada por faixa). */
const FAIXAS_GRUPO = [
  { ate: 3, vezes: 1.15 },
  { ate: 9, vezes: 1.3 },
  { ate: 19, vezes: 1.45 },
  { ate: Infinity, vezes: 1.6 },
]

/** Grade na tela: cada célula de ~RAIO_GRUPO_PX junta quem caiu nela; célula com um só continua caminhão. */
function agrupar(cams: Caminhao[], onde: (c: Caminhao) => { pos: LngLat }, rumo: (c: Caminhao) => number, zoom: number) {
  const grau = (RAIO_GRUPO_PX * 360) / (512 * 2 ** zoom) // graus de longitude por célula neste zoom
  const celulas = new Map<string, { cams: Caminhao[]; lng: number; lat: number }>()
  for (const c of cams) {
    const [lng, lat] = onde(c).pos
    const k = `${Math.floor(lng / grau)}:${Math.floor(lat / grau)}`
    const cel = celulas.get(k) ?? { cams: [], lng: 0, lat: 0 }
    cel.cams.push(c)
    cel.lng += lng
    cel.lat += lat
    celulas.set(k, cel)
  }
  const soltos: Caminhao[] = []
  const grupos: Grupo[] = []
  for (const cel of celulas.values()) {
    if (cel.cams.length === 1) soltos.push(cel.cams[0])
    else grupos.push({ grupo: true, n: cel.cams.length, rumo: rumo(cel.cams[0]), pos: [cel.lng / cel.cams.length, cel.lat / cel.cams.length] })
  }
  return { soltos: soltos.sort((a, b) => a.id - b.id), grupos }
}

// ---------- Baú na cor da transportadora (variações do .glb montadas no navegador) ----------

/**
 * Cria uma cópia do .glb em que o baú ("Baú branco") usa um material próprio na cor pedida. O material branco é
 * dividido com a cabine, então o baú ganha uma cópia dele; o resto do modelo (e o arquivo original) não muda.
 */
function glbComBau(original: ArrayBuffer, hex: string) {
  const dv = new DataView(original)
  const tamJson = dv.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(original, 20, tamJson)))
  const n = Number.parseInt(hex.slice(1), 16)
  const linear = (c: number) => ((c / 255) ** 2.2) // glTF guarda a cor em espaço linear
  const cor = [linear((n >> 16) & 255), linear((n >> 8) & 255), linear(n & 255), 1]
  for (const mesh of json.meshes as { name?: string; primitives: { material?: number }[] }[]) {
    if (!mesh.name?.startsWith('Baú')) continue
    for (const p of mesh.primitives) {
      const base = json.materials[p.material ?? -1]
      if (!base || !/branco/i.test(base.name ?? '')) continue // só a lona/caixa branca do baú
      json.materials.push({ ...base, name: `Baú ${hex}`, pbrMetallicRoughness: { ...base.pbrMetallicRoughness, baseColorFactor: cor } })
      p.material = json.materials.length - 1
    }
  }
  // remonta o GLB: cabeçalho + JSON (alinhado em 4 bytes com espaços) + o mesmo bloco binário
  let texto = JSON.stringify(json)
  while (new TextEncoder().encode(texto).length % 4) texto += ' '
  const bytesJson = new TextEncoder().encode(texto)
  const resto = new Uint8Array(original, 20 + tamJson)
  const saida = new Uint8Array(12 + 8 + bytesJson.length + resto.length)
  const out = new DataView(saida.buffer)
  out.setUint32(0, 0x46546c67, true) // "glTF"
  out.setUint32(4, 2, true)
  out.setUint32(8, saida.length, true)
  out.setUint32(12, bytesJson.length, true)
  out.setUint32(16, 0x4e4f534a, true) // "JSON"
  saida.set(bytesJson, 20)
  saida.set(resto, 20 + bytesJson.length)
  return URL.createObjectURL(new Blob([saida], { type: 'model/gltf-binary' }))
}

let original: Promise<ArrayBuffer> | null = null
const urls = new Map<string, string>()
/** URL do modelo com o baú na cor (montada uma vez por cor). Enquanto não fica pronto, a camada usa o modelo branco. */
export const modelosProntos = shallowRef(new Map<string, string>())
function pedirModelo(hex: string) {
  if (urls.has(hex)) return
  urls.set(hex, '')
  original ??= fetch(MODELO).then((r) => r.arrayBuffer())
  void original
    .then((buf) => {
      urls.set(hex, glbComBau(buf, hex))
      modelosProntos.value = new Map([...urls].filter(([, u]) => u))
    })
    .catch(() => urls.delete(hex))
}

// ---------- Camadas ----------

type Opcoes = {
  prefixo: string
  cams: Caminhao[]
  /** Muda quando o conjunto de caminhões muda (camada nova, sem deslizar um caminhão até o lugar de outro). */
  geracao: string
  /** Muda a cada quadro enquanto algum caminhão anda ou gira. */
  quadro: number
  zoom: number
  onde: (c: Caminhao) => { pos: LngLat }
  rumo: (c: Caminhao) => number
  corDaTransportadora: (c: Caminhao) => string
  selecionado?: number | null
  pickable?: boolean
}

export function camadasDosCaminhoes(o: Opcoes): Layer[] {
  const px = pxPorMetro(o.zoom)
  const out: Layer[] = []
  if (o.zoom < ZOOM_AGRUPAR) {
    const { soltos, grupos } = agrupar(o.cams, o.onde, o.rumo, o.zoom)
    // o selecionado nunca some dentro de um grupo
    const sel = o.cams.find((c) => c.id === o.selecionado)
    o = { ...o, cams: sel && !soltos.includes(sel) ? [...soltos, sel] : soltos, geracao: `${o.geracao}-${soltos.length}` }
    // Caminhão gigante: o mesmo modelo, maior conforme a quantidade (sizeMinPixels é por camada, daí uma por faixa)
    let de = 2
    for (const f of FAIXAS_GRUPO) {
      const daFaixa = grupos.filter((g) => g.n >= de && g.n <= f.ate)
      de = f.ate + 1
      if (!daFaixa.length) continue
      out.push(
        new ScenegraphLayer<Grupo>({
          id: `${o.prefixo}-grupo-${f.vezes}`,
          data: daFaixa,
          scenegraph: MODELO,
          getPosition: (g) => [...g.pos, 0],
          getOrientation: (g) => [0, 180 - g.rumo, 90],
          // de longe o tamanho na tela é o mínimo de pixels: é ele que faz o gigante ser maior
          sizeScale: f.vezes,
          sizeMinPixels: px * f.vezes,
          _lighting: 'pbr',
          pickable: true,
          updateTriggers: { getPosition: o.quadro, getOrientation: o.quadro },
        }),
      )
    }
    // quantos caminhões há no gigante: etiqueta preta em cima dele
    out.push(
      new TextLayer<Grupo>({
        id: `${o.prefixo}-grupos-n`,
        data: grupos,
        getPosition: (g) => g.pos,
        getText: (g) => String(g.n),
        getSize: 13,
        getPixelOffset: [0, -30],
        background: true,
        getBackgroundColor: [0, 0, 0, 230],
        backgroundPadding: [6, 3],
        getColor: [255, 255, 255, 255],
        fontFamily: 'system-ui, "Helvetica Neue", Helvetica, Arial, sans-serif',
        fontWeight: 700,
        characterSet: '0123456789',
        updateTriggers: { getPosition: o.quadro },
      }),
    )
  }
  if (o.zoom >= ZOOM_DISCO) {
    out.push(
      new ScatterplotLayer<Caminhao>({
        id: `${o.prefixo}-status-${o.geracao}`,
        data: o.cams,
        getPosition: (c) => o.onde(c).pos,
        getFillColor: (c) => rgba(STATUS[c.status].cor, 230),
        getRadius: (c) => (c.id === o.selecionado ? 13 : 8),
        radiusUnits: 'pixels',
        stroked: true,
        getLineColor: (c) => (c.id === o.selecionado ? [0, 0, 0, 255] : [255, 255, 255, 255]),
        lineWidthUnits: 'pixels',
        getLineWidth: (c) => (c.id === o.selecionado ? 3 : 1.5),
        pickable: o.pickable,
        updateTriggers: { getPosition: o.quadro, getRadius: o.selecionado, getLineColor: o.selecionado, getLineWidth: o.selecionado },
      }),
    )
  }
  // Um grupo por modelo: com o teste ligado, um por cor de transportadora (o baú muda de cor); senão, um só
  const grupos = new Map<string, Caminhao[]>()
  for (const c of o.cams) {
    let url = MODELO
    if (CARGA_NA_COR_DA_TRANSPORTADORA) {
      const hex = o.corDaTransportadora(c)
      pedirModelo(hex)
      url = modelosProntos.value.get(hex) ?? MODELO
    }
    grupos.set(url, [...(grupos.get(url) ?? []), c])
  }
  let i = 0
  for (const [url, cams] of grupos) {
    out.push(
      new ScenegraphLayer<Caminhao>({
        id: `${o.prefixo}-3d-${o.geracao}-${i++}-${url.slice(-8)}`,
        data: cams,
        scenegraph: url,
        getPosition: (c) => [...o.onde(c).pos, 0],
        // glTF é Y para cima com a frente em +Z: roll 90 deixa em pé; a frente fica para o sul, daí 180 − rumo
        getOrientation: (c) => [0, 180 - o.rumo(c), 90],
        sizeScale: 1,
        sizeMinPixels: px,
        _lighting: 'pbr', // usa os materiais do .glb; precisa das luzes do mapa (sem elas o modelo sai preto)
        pickable: o.pickable,
        updateTriggers: { getPosition: o.quadro, getOrientation: o.quadro },
      }),
    )
  }
  return out
}
