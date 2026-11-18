// Movimento suave dos caminhões no mapa, sempre em cima da estrada.
// O servidor manda o progresso de cada caminhão uma vez por minuto simulado (MS_POR_MINUTO, hoje 2 s). Em vez de
// deslizar em linha reta entre duas posições (corta curvas e sai da rua), a tela anda com o caminhão pelo próprio
// caminho, quadro a quadro: ida (origem → triagem), chamado (triagem → terminal) e volta (terminal → origem/garagem).
// O caminho da volta é montado igual ao motor do backend (sim/motor.ts, rotaDeVolta).
//
// Caminhões juntos: cada um fica ONDE ESTÁ DE VERDADE e encolhe para não cobrir o vizinho. O tamanho na tela depende
// do zoom (de longe, ~45 px cobrem quilômetros); a escala de cada caminhão é a distância na tela até o mais próximo
// dividida pelo comprimento dele (entre ESCALA_MIN e 1). Sozinho, tamanho normal. `escala(c)` vai para o modelo 3D.
import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import type { Caminhao, EstadoMapa, LngLat } from './api'
import { FORA_DO_MAPA, pxPorMetro } from './caminhao3d'

const RAD = Math.PI / 180
const MIN_CHAMADO_ATE_DESCARGA = 5 // igual a config.ts do backend
// Atraso de rede: se a próxima atualização demorar, o caminhão continua um pouco no mesmo ritmo em vez de parar
const FOLGA = 1.5

const COMPRIMENTO_M = 15.4 // caminhão do modelo 3D
const ESPACO = 1.1 // folga entre vizinhos, em comprimentos de caminhão
const ESCALA_MIN = 0.35 // menor tamanho de um caminhão no meio de muitos

function distKm(a: LngLat, b: LngLat) {
  const dLat = (b[1] - a[1]) * RAD
  const dLng = (b[0] - a[0]) * RAD
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLng / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}
function acumulado(p: LngLat[]) {
  const acc = [0]
  for (let i = 1; i < p.length; i++) acc.push(acc[i - 1] + distKm(p[i - 1], p[i]))
  return acc
}
/** Rumo (graus a partir do norte, sentido horário), como `rumo` do backend. */
function rumo(a: LngLat, b: LngLat) {
  const y = Math.sin((b[0] - a[0]) * RAD) * Math.cos(b[1] * RAD)
  const x = Math.cos(a[1] * RAD) * Math.sin(b[1] * RAD) - Math.sin(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.cos((b[0] - a[0]) * RAD)
  return ((Math.atan2(y, x) / RAD) + 360) % 360
}
/** Ponto na fração `f` do caminho (pela distância) e o rumo do trecho. */
function noCaminho(path: LngLat[], acc: number[], f: number) {
  if (path.length < 2) return { pos: path[0], rumo: null as number | null }
  const alvo = Math.min(1, Math.max(0, f)) * acc[acc.length - 1]
  let i = 1
  while (i < acc.length - 1 && acc[i] < alvo) i++
  const t = Math.min(1, Math.max(0, (alvo - acc[i - 1]) / (acc[i] - acc[i - 1] || 1)))
  const a = path[i - 1]
  const b = path[i]
  return { pos: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as LngLat, rumo: rumo(a, b) as number | null }
}

type Caminho = { path: LngLat[]; acc: number[] }
const caminhos = new Map<string, Caminho>()
const guardar = (chave: string, path: () => LngLat[]) => {
  if (!caminhos.has(chave)) {
    const p = path()
    caminhos.set(chave, { path: p, acc: acumulado(p) })
  }
  return chave
}

/** Em que caminho o caminhão está andando agora e em que fração dele (null = parado numa vaga). */
function trechoDe(e: EstadoMapa, c: Caminhao): { chave: string; p: number } | null {
  const t = e.terminais.find((x) => x.id === c.terminalId)
  const ida = c.rota ? e.linhas[c.rota.linha] : null
  if (ida && (c.status === 'a_caminho' || c.status === 'atrasado' || (c.status === 'no_patio' && c.progresso < 1)))
    return { chave: guardar(`ida:${c.rota!.linha}`, () => ida), p: c.progresso }
  if (c.status === 'retornando' && ida && t) {
    const garagem = c.garagem !== null ? e.linhas[c.garagem] : null
    const paraGaragem = !c.cotas.some((x) => x.status === 'atribuida') && !!garagem && garagem.length > 1
    const chave = `volta:${t.id}:${c.rota!.linha}:${paraGaragem ? c.garagem : 'origem'}:${t.caminhoTriagem.length}`
    return { chave: guardar(chave, () => [...t.caminhoTriagem].reverse().concat(paraGaragem ? garagem! : [...ida].reverse())), p: c.progresso }
  }
  if (c.status === 'chamado' && t && c.statusDesde && t.caminhoTriagem.length > 1) {
    const f = (+new Date(e.relogio.agora) - +new Date(c.statusDesde)) / (MIN_CHAMADO_ATE_DESCARGA * 60_000)
    return { chave: guardar(`chamado:${t.id}:${t.caminhoTriagem.length}`, () => t.caminhoTriagem), p: Math.min(1, Math.max(0, f)) }
  }
  return null
}

type Anim = { chave: string; de: number; para: number; t0: number }

/**
 * Liga o movimento suave a um estado da operação. `onde(c)` dá a posição e o rumo para desenhar agora;
 * `quadro` muda a cada quadro enquanto algum caminhão anda (use em updateTriggers / para redesenhar).
 */
export function usarMovimento(estado: Ref<EstadoMapa | null>, zoom: Ref<number>) {
  const anim = new Map<number, Anim>()
  let desenho = new Map<number, { pos: LngLat; rumo: number | null }>()
  let escalas = new Map<number, number>()
  let sujo = true
  let dur = 2000
  const quadro = ref(0)

  const progresso = (a: Anim, agora: number) => {
    const fim = Math.min(1, a.para + (a.para - a.de) * (FOLGA - 1))
    return Math.min(fim, a.de + (a.para - a.de) * ((agora - a.t0) / dur))
  }

  watch(
    estado,
    (e) => {
      if (!e) return
      dur = e.msPorMinuto ?? 2000
      const agora = performance.now()
      const vivos = new Set<number>()
      for (const c of e.caminhoes) {
        const tr = trechoDe(e, c)
        if (!tr) continue
        vivos.add(c.id)
        const a = anim.get(c.id)
        // mesmo caminho: continua de onde está desenhado agora; caminho novo (ou voltou): começa onde o servidor diz
        const atual = a && a.chave === tr.chave && tr.p >= progresso(a, agora) - 0.02 ? progresso(a, agora) : tr.p
        anim.set(c.id, { chave: tr.chave, de: atual, para: tr.p, t0: agora })
      }
      for (const id of anim.keys()) if (!vivos.has(id)) anim.delete(id)
      sujo = true
    },
    { immediate: true },
  )
  // mudou o zoom: o caminhão muda de tamanho na tela, então as filas mudam de espaçamento
  watch(zoom, () => {
    sujo = true
    quadro.value++
  })

  /** Posição real de cada caminhão neste quadro e a escala para não cobrir o vizinho. */
  function calcular() {
    const e = estado.value
    desenho = new Map()
    escalas = new Map()
    if (!e) return
    const agora = performance.now()
    const z = zoom.value
    const mpp = (40075016.686 * Math.cos(-26.3 * RAD)) / (512 * 2 ** z) // metros por pixel na região
    const comprimentoKm = (COMPRIMENTO_M * Math.max(1 / mpp, pxPorMetro(z)) * mpp) / 1000 // caminhão na tela, em km
    const visiveis: { c: Caminhao; pos: LngLat; rumo: number | null }[] = []
    for (const c of e.caminhoes) {
      const a = anim.get(c.id)
      const cam = a && caminhos.get(a.chave)
      const d = a && cam && cam.path.length > 1 ? noCaminho(cam.path, cam.acc, progresso(a, agora)) : { pos: [c.lng, c.lat] as LngLat, rumo: null }
      desenho.set(c.id, d)
      if (!FORA_DO_MAPA.has(c.status)) visiveis.push({ c, pos: d.pos, rumo: d.rumo })
    }
    // vizinho mais perto na tela (só entre os que aparecem): encolhe até caber. Quem vem no sentido contrário não
    // conta: os dois só se cruzam (senão encolhiam cada vez mais até se cruzar e voltavam de repente)
    const contrario = (a: number | null, b: number | null) => a !== null && b !== null && Math.abs((((a - b) % 360) + 540) % 360 - 180) > 90
    for (const v of visiveis) {
      let perto = Infinity
      for (const o of visiveis) if (o !== v && !contrario(v.rumo, o.rumo)) perto = Math.min(perto, distKm(v.pos, o.pos))
      escalas.set(v.c.id, Math.min(1, Math.max(ESCALA_MIN, perto / (comprimentoKm * ESPACO))))
    }
  }

  let raf = 0
  const passo = () => {
    if (anim.size) {
      sujo = true
      quadro.value++
    }
    raf = requestAnimationFrame(passo)
  }
  raf = requestAnimationFrame(passo)
  onBeforeUnmount(() => cancelAnimationFrame(raf))

  function onde(c: Caminhao): { pos: LngLat; rumo: number | null } {
    if (sujo) {
      calcular()
      sujo = false
    }
    return desenho.get(c.id) ?? { pos: [c.lng, c.lat], rumo: null }
  }
  /** 1 = tamanho normal; menor quando há caminhões colados (ver calcular). */
  function escala(c: Caminhao) {
    if (sujo) {
      calcular()
      sujo = false
    }
    return escalas.get(c.id) ?? 1
  }

  return { onde, escala, quadro }
}
