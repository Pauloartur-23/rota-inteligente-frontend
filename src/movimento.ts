// Movimento suave dos caminhões no mapa, sempre em cima da estrada.
// O servidor manda o progresso de cada caminhão uma vez por minuto simulado (MS_POR_MINUTO, hoje 2 s). Em vez de
// deslizar em linha reta entre duas posições (corta curvas e sai da rua), a tela anda com o caminhão pelo próprio
// caminho, quadro a quadro: ida (origem → triagem), chamado (triagem → terminal) e volta (terminal → origem/garagem).
// O caminho da volta é montado igual ao motor do backend (sim/motor.ts, rotaDeVolta).
//
// Filas (nenhum caminhão em cima do outro): o tamanho do caminhão na tela depende do zoom (de longe, ~45 px cobrem
// quilômetros). A cada quadro, com o tamanho atual:
// - na estrada, quem vem atrás no mesmo caminho fica pelo menos um caminhão atrás do da frente; onde rotas diferentes
//   se juntam na mesma estrada (mesmo sentido), quem tem mais estrada pela frente espera;
// - parados (garagem, triagem, terminal), os que estão juntos formam fileiras, um atrás do outro, todos virados igual.
// É só desenho: o servidor continua mandando a posição real.
import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import type { Caminhao, EstadoMapa, LngLat } from './api'
import { pxPorMetro } from './caminhao3d'

const RAD = Math.PI / 180
const MIN_CHAMADO_ATE_DESCARGA = 5 // igual a config.ts do backend
// Atraso de rede: se a próxima atualização demorar, o caminhão continua um pouco no mesmo ritmo em vez de parar
const FOLGA = 1.5

const COMPRIMENTO_M = 15.4 // caminhão do modelo 3D
const ESPACO = 1.15 // distância entre caminhões na fila, em comprimentos de caminhão
const POR_FILEIRA = 4 // parados: caminhões por fileira (bloco mais quadrado de longe)
const RUMO_PARADOS = 90 // parados olham para leste; a fileira cresce para oeste
const JUNTOS_KM = 0.6 // parados a menos disto formam um grupo (garagem, triagem, berços)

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

  /** Posição desenhada de todos os caminhões neste quadro, com as filas aplicadas. */
  function calcular() {
    const e = estado.value
    desenho = new Map()
    if (!e) return
    const agora = performance.now()
    const z = zoom.value
    const mpp = (40075016.686 * Math.cos(-26.3 * RAD)) / (512 * 2 ** z) // metros por pixel na região
    const comprimentoPx = COMPRIMENTO_M * Math.max(1 / mpp, pxPorMetro(z))
    const passoKm = (comprimentoPx * ESPACO * mpp) / 1000

    // ---- na estrada ----
    type Andando = { c: Caminhao; chave: string; cam: Caminho; f: number }
    const andando: Andando[] = []
    const parados: Caminhao[] = []
    for (const c of e.caminhoes) {
      const a = anim.get(c.id)
      const cam = a && caminhos.get(a.chave)
      if (a && cam && cam.path.length > 1) andando.push({ c, chave: a.chave, cam, f: progresso(a, agora) })
      else parados.push(c)
    }
    const total = (m: Andando) => m.cam.acc[m.cam.acc.length - 1] || 1
    // mesmo caminho: cada um fica pelo menos um caminhão atrás do da frente
    const porCaminho = new Map<string, Andando[]>()
    for (const m of andando) porCaminho.set(m.chave, [...(porCaminho.get(m.chave) ?? []), m])
    for (const lista of porCaminho.values()) {
      lista.sort((a, b) => b.f - a.f)
      for (let i = 1; i < lista.length; i++) lista[i].f = Math.max(0, Math.min(lista[i].f, lista[i - 1].f - passoKm / total(lista[i])))
    }
    // caminhos diferentes na mesma estrada e no mesmo sentido: quem tem mais estrada pela frente espera
    const ponto = (m: Andando) => noCaminho(m.cam.path, m.cam.acc, m.f)
    for (let volta = 0; volta < 3; volta++) {
      const pts = andando.map(ponto)
      for (let i = 0; i < andando.length; i++)
        for (let k = i + 1; k < andando.length; k++) {
          const [a, b] = [andando[i], andando[k]]
          if (a.chave === b.chave) continue
          const d = distKm(pts[i].pos, pts[k].pos)
          const giro = Math.abs((((pts[i].rumo ?? 0) - (pts[k].rumo ?? 0) + 540) % 360) - 180)
          if (d >= passoKm || giro > 35) continue
          const atras = (1 - a.f) * total(a) > (1 - b.f) * total(b) ? a : b
          atras.f = Math.max(0, atras.f - (passoKm - d) / total(atras))
        }
    }
    for (const m of andando) desenho.set(m.c.id, ponto(m))

    // ---- parados: fileiras ----
    // De perto o pátio do servidor (vagas de ~45 m) já não sobrepõe; só reorganiza quando o caminhão fica maior que a vaga
    if (passoKm * 1000 <= 45) {
      for (const c of parados) desenho.set(c.id, { pos: [c.lng, c.lat], rumo: null })
      return
    }
    const grupos: { base: LngLat; cams: Caminhao[] }[] = []
    for (const c of [...parados].sort((a, b) => a.id - b.id)) {
      const g = grupos.find((x) => distKm(x.base, [c.lng, c.lat]) < JUNTOS_KM)
      if (g) g.cams.push(c)
      else grupos.push({ base: [c.lng, c.lat], cams: [c] })
    }
    const kmLng = 111.32 * Math.cos(-26.3 * RAD)
    for (const g of grupos) {
      if (g.cams.length === 1) {
        desenho.set(g.cams[0].id, { pos: [g.cams[0].lng, g.cams[0].lat], rumo: null })
        continue
      }
      g.cams.forEach((c, i) => {
        const coluna = i % POR_FILEIRA
        const fileira = Math.floor(i / POR_FILEIRA)
        // fileira cresce para oeste (um atrás do outro); fileiras novas ao sul, com a largura de um caminhão e folga
        desenho.set(c.id, { pos: [g.base[0] - (coluna * passoKm) / kmLng, g.base[1] - (fileira * passoKm * 0.4) / 110.57], rumo: RUMO_PARADOS })
      })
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

  return { onde, quadro }
}
