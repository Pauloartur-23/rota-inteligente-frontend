// Marcadores fixos da operação no mapa (DOM do MapLibre): porto, terminais, triagens, transportadoras e clientes.
// Usados pelo mapa da operação, pela fila do porto/terminal e pela página Locais. Estilo em style.css (.mk-*).
import { AmbientLight, DirectionalLight, LightingEffect } from '@deck.gl/core'
import { PathLayer, ScatterplotLayer } from '@deck.gl/layers'
import { ScenegraphLayer } from '@deck.gl/mesh-layers'
import * as maplibregl from 'maplibre-gl'
import type { EstadoMapa, LngLat, Triagem } from './api'

/** Ícones de traço 24×24 (mesmo estilo da navegação). */
export const ICONES = {
  porto: 'M12 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 7v14M8 10h8M5 13a7 7 0 0 0 14 0',
  terminal: 'M3 21h18M5 21V11h5v10M10 15h9v6M7 11V4l10 3M17 7v5',
  triagem: 'M4 21V5M4 5h11l-2 3.5L15 12H4M9 21v-5h6v5',
  transportadora: 'M2 7h11v9H2zM13 10h4.5l3.5 3.5V16h-8M6 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01',
  cliente: 'M3 21V9l9-5 9 5v12M3 21h18M8 21v-6h8v6M8 12h8',
} as const
export type TipoLocal = keyof typeof ICONES

export const ROTULO_LOCAL: Record<TipoLocal, string> = { porto: 'Porto', terminal: 'Terminal', triagem: 'Pátio de triagem', transportadora: 'Transportadora', cliente: 'Cliente' }

const NS = 'http://www.w3.org/2000/svg'
export function icone(tipo: TipoLocal) {
  const s = document.createElementNS(NS, 'svg')
  s.setAttribute('viewBox', '0 0 24 24')
  s.setAttribute('aria-hidden', 'true')
  const p = document.createElementNS(NS, 'path')
  p.setAttribute('d', ICONES[tipo])
  s.append(p)
  const bola = document.createElement('span')
  bola.className = `mk-ico mk-ico-${tipo}`
  bola.append(s)
  return bola
}

function el(classe: string, filhos: (Node | string)[]) {
  const d = document.createElement('div')
  d.className = classe
  for (const f of filhos) d.append(f)
  return d
}
function txt(classe: string, texto: string) {
  const s = document.createElement('span')
  s.className = classe
  s.textContent = texto
  return s
}

export type Mostrar = Partial<Record<TipoLocal | 'empresas', boolean>>
const TUDO: Mostrar = { porto: true, terminal: true, triagem: true, transportadora: true, empresas: true }

/**
 * Cria os marcadores da operação. Devolve `remover` e os elementos dos terminais (a tela marca o pausado).
 * Rótulo à direita do ícone; o nome some de longe (classe zoom-longe no contêiner do mapa).
 */
export function marcadoresDaOperacao(mapa: maplibregl.Map, e: EstadoMapa, mostrar: Mostrar = TUDO) {
  const lista: maplibregl.Marker[] = []
  const terminais = new Map<number, HTMLElement>()
  const por = (elem: HTMLElement, p: LngLat, anchor: maplibregl.PositionAnchor = 'left', offset: [number, number] = [-14, 0]) =>
    lista.push(new maplibregl.Marker({ element: elem, anchor, offset }).setLngLat(p).addTo(mapa))

  if (mostrar.empresas) {
    // Rótulo vai para a esquerda quando há outra empresa logo a leste (Jaraguá, a 22 km de Joinville)
    for (const emp of e.empresas) {
      const vizinhaALeste = e.empresas.some((o) => o !== emp && o.lng > emp.lng && o.lng - emp.lng < 0.35 && Math.abs(o.lat - emp.lat) < 0.35)
      const rotulo = el('mk mk-empresa', [txt('mk-letra', emp.nome.slice(-1)), txt('mk-texto', emp.cidade), txt('mk-sub mk-texto', emp.tipo)])
      por(el(`mk-ancora${vizinhaALeste ? ' esq' : ''}`, [rotulo]), [emp.lng, emp.lat], 'center', [0, 0])
    }
  }
  if (mostrar.transportadora) {
    for (const t of e.transportadoras) {
      if (t.lat == null || t.lng == null) continue
      por(el('mk mk-local mk-transportadora', [icone('transportadora'), txt('mk-texto', t.nome)]), [t.lng, t.lat])
    }
  }
  if (mostrar.triagem) {
    for (const t of e.triagens) por(el('mk mk-local mk-triagem', [icone('triagem'), txt('mk-texto', t.nome), txt('mk-sub mk-texto', `cerca de ${t.raioKm} km`)]), [t.lng, t.lat])
  }
  // rótulo do porto à esquerda: o terminal do seed fica a 500 m, à direita
  // o modelo 3D do porto fica no ponto: os rótulos do porto e dos terminais vão para o lado, sem cobrir o modelo
  if (mostrar.porto) por(el('mk mk-local mk-porto', [icone('porto'), txt('mk-texto', e.porto.nome)]), [e.porto.lng, e.porto.lat], 'right', [-26, -22])
  if (mostrar.terminal) {
    for (const t of e.terminais) {
      const m = el('mk mk-local mk-terminal', [icone('terminal'), txt('mk-texto', t.nome)])
      m.classList.toggle('pausado', t.status === 'pausado')
      terminais.set(t.id, m)
      por(m, [t.lng, t.lat], 'left', [26, -22])
    }
  }
  return {
    terminais,
    remover: () => lista.forEach((m) => m.remove()),
  }
}

// Modelo 3D do porto (cais, armazém, silos, contêineres, guindaste), usado no ponto do porto e em cada terminal.
// ~10 unidades de largura: TAMANHO_PORTO dá ~500 m reais; de longe nunca fica com menos de ~60 px.
export const MODELO_PORTO = '/models/porto-low-poly.glb'
const TAMANHO_PORTO = 50
const PX_MIN_PORTO = 6
const LARGURA_PORTO = 10 // unidades do modelo

/**
 * Escala de cada modelo do porto/terminal para um não cobrir o outro (o porto e o terminal do seed ficam a 500 m):
 * distância até o mais próximo ÷ largura do modelo na tela neste zoom, entre 0,3 e 1. Sozinho, tamanho normal.
 */
function escalasDosPortos(pts: { lat: number; lng: number }[], zoom: number) {
  const R = Math.PI / 180
  const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
    const h = Math.sin(((b.lat - a.lat) * R) / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(((b.lng - a.lng) * R) / 2) ** 2
    return 12742 * Math.asin(Math.sqrt(h))
  }
  const mpp = (40075016.686 * Math.cos(-26.3 * R)) / (512 * 2 ** zoom) // metros por pixel
  const larguraKm = (LARGURA_PORTO * Math.max(TAMANHO_PORTO / mpp, PX_MIN_PORTO) * mpp) / 1000
  return new Map(
    pts.map((p) => {
      const perto = Math.min(Infinity, ...pts.filter((o) => o !== p).map((o) => km(p, o)))
      return [p, Math.min(1, Math.max(0.3, perto / (larguraKm * 1.05)))]
    }),
  )
}

/** Luz de dia para os materiais PBR dos modelos 3D (sem ela saem pretos). Use em `effects` do overlay. */
export const LUZES = new LightingEffect({
  ambiente: new AmbientLight({ color: [255, 255, 255], intensity: 1.6 }),
  sol: new DirectionalLight({ color: [255, 250, 240], intensity: 2.4, direction: [1, 1, -2] }),
})

/**
 * Camadas do deck.gl dos locais: a cerca de cada triagem e o 2º trecho do trajeto (triagem → terminal).
 * O 1º trecho (origem → triagem) é a rota de cada caminhão, desenhada por quem usa.
 */
export function camadasDosLocais(e: EstadoMapa, prefixo = 'locais', zoom = 9) {
  const portos = [e.porto, ...e.terminais]
  const escala = escalasDosPortos(portos, zoom)
  return [
    new ScatterplotLayer<Triagem>({
      id: `${prefixo}-cercas`,
      data: e.triagens,
      getPosition: (t) => [t.lng, t.lat],
      getRadius: (t) => t.raioKm * 1000,
      radiusUnits: 'meters',
      stroked: true,
      getFillColor: [255, 192, 67, 26],
      getLineColor: [201, 148, 0, 200],
      lineWidthUnits: 'pixels',
      getLineWidth: 1.5,
    }),
    new PathLayer<EstadoMapa['terminais'][number]>({
      id: `${prefixo}-triagem-terminal`,
      data: e.terminais.filter((t) => t.caminhoTriagem.length > 1),
      getPath: (t) => t.caminhoTriagem,
      getColor: [5, 148, 79, 200],
      getWidth: 3,
      widthUnits: 'pixels',
      capRounded: true,
      jointRounded: true,
    }),
    new ScenegraphLayer<{ lat: number; lng: number }>({
      id: `${prefixo}-portos-3d`,
      data: portos,
      scenegraph: MODELO_PORTO,
      getPosition: (p) => [p.lng, p.lat, 0],
      getOrientation: [0, 0, 90], // glTF é Y para cima: roll 90 deixa em pé
      getScale: (p) => {
        const s = escala.get(p) ?? 1
        return [s, s, s]
      },
      updateTriggers: { getScale: zoom },
      sizeScale: TAMANHO_PORTO,
      sizeMinPixels: PX_MIN_PORTO,
      _lighting: 'pbr',
    }),
  ]
}

/** Muda quando algum local aparece, some ou muda de lugar: a tela recria os marcadores. */
export const chaveDosLocais = (e: EstadoMapa) =>
  JSON.stringify([
    e.terminais.map((t) => [t.id, t.lat, t.lng]),
    e.triagens.map((t) => [t.id, t.lat, t.lng, t.raioKm]),
    e.transportadoras.map((t) => [t.id, t.lat, t.lng]),
    e.empresas.map((t) => [t.id, t.lat, t.lng]),
  ])
