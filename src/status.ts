import type { Caminhao, Navio, StatusCaminhao } from './api'

/**
 * Cores do prompt (cinza fila, azul liberado, laranja a caminho, amarelo pátio, verde descarga/concluído,
 * vermelho atraso) nos tons da paleta Base, o design system da Uber.
 */
export const STATUS: Record<StatusCaminhao, { rotulo: string; cor: string }> = {
  na_fila_empresa: { rotulo: 'Na fila da empresa', cor: '#757575' },
  liberado: { rotulo: 'Liberado', cor: '#276ef1' },
  a_caminho: { rotulo: 'A caminho', cor: '#ff6937' },
  atrasado: { rotulo: 'Atrasado', cor: '#e11900' },
  no_patio: { rotulo: 'No pátio', cor: '#ffc043' },
  em_triagem: { rotulo: 'Em triagem', cor: '#ffc043' },
  triado: { rotulo: 'Liberado pela triagem', cor: '#c99400' },
  chamado: { rotulo: 'Chamado', cor: '#c99400' },
  descarregando: { rotulo: 'Descarregando', cor: '#05944f' },
  retornando: { rotulo: 'Voltando', cor: '#7356bf' },
  concluido: { rotulo: 'Concluído', cor: '#03703c' },
  perdeu_vaga: { rotulo: 'Perdeu a vaga', cor: '#ab1300' },
}

/** Ordem do fluxo (contadores e lista). */
export const ORDEM_STATUS = Object.keys(STATUS) as StatusCaminhao[]

/** Etapas para o seletor do painel: agrupam os 9 status em onde o caminhão está. */
export const ETAPAS = [
  { id: 'origem', rotulo: 'Na origem', status: ['na_fila_empresa', 'liberado'] },
  { id: 'estrada', rotulo: 'Na estrada', status: ['a_caminho', 'atrasado', 'perdeu_vaga'] },
  { id: 'porto', rotulo: 'No porto', status: ['no_patio', 'em_triagem', 'triado', 'chamado', 'descarregando'] },
  { id: 'volta', rotulo: 'Voltando', status: ['retornando'] },
  { id: 'concluido', rotulo: 'Concluídos', status: ['concluido'] },
] as const satisfies readonly { id: string; rotulo: string; status: readonly StatusCaminhao[] }[]

export const EM_VIAGEM: StatusCaminhao[] = ['a_caminho', 'atrasado']

export function rgba(hex: string, a = 255): [number, number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a]
}

const fmtHora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
const fmtData = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'America/Sao_Paulo' })
export const hora = (d?: string | Date | null) => (d ? fmtHora.format(new Date(d)) : '—')
export const data = (d?: string | Date | null) => (d ? fmtData.format(new Date(d)) : '')
export const minutos = (n: number) => (n >= 60 ? `${Math.floor(n / 60)} h ${String(Math.round(n % 60)).padStart(2, '0')}` : `${Math.round(n)} min`)

/** Previsão de chegada ao pátio: quem está rodando usa o progresso; quem ainda não saiu, a rota planejada. */
export function previsaoChegada(c: Caminhao, agora: string | undefined) {
  if (!c.rota) return null
  if (EM_VIAGEM.includes(c.status) && agora) return new Date(+new Date(agora) + (1 - c.progresso) * c.rota.tempoComTransitoMin * 60_000)
  if (c.status === 'liberado') return new Date(c.rota.chegadaPrevista)
  return null
}

export const operacao = (n?: Navio) =>
  !n ? '' : n.tipoOperacao === 'exportacao' ? `Exportação · ${n.produto} (chega cheio)` : `Importação · ${n.produto} (chega vazio para buscar)`

/** Uma linha que resume o momento do caminhão (lista lateral). */
export function resumo(c: Caminhao, agora: string | undefined) {
  const chegada = previsaoChegada(c, agora)
  switch (c.status) {
    case 'na_fila_empresa':
      return 'Sem cota hoje: espera na empresa'
    case 'liberado':
      return `Sai às ${hora(c.cota?.horaSaidaSugerida)} · janela ${hora(c.cota?.janelaInicio)}`
    case 'a_caminho':
      return `Chega ${hora(chegada)} · ${Math.round(c.progresso * 100)}% da rota`
    case 'atrasado':
      return `Chega ${hora(chegada)}, depois da janela`
    case 'no_patio':
      return c.progresso < 1 ? 'Entrou na cerca de 2 km' : `No pátio desde ${hora(c.horaChegadaPatio)}`
    case 'em_triagem':
      return `Em triagem desde ${hora(c.statusDesde)}`
    case 'triado':
      return 'Liberado pela triagem: aguarda o terminal'
    case 'chamado':
      return 'Indo do pátio ao terminal'
    case 'descarregando':
      return `Descarregando desde ${hora(c.statusDesde)}`
    case 'retornando':
      return c.cota?.status === 'atribuida' ? `Voltando para carregar · próxima saída ${hora(c.cota.horaSaidaSugerida)}` : 'Voltando para a garagem'
    case 'concluido':
      return `Concluído às ${hora(c.statusDesde)}`
    case 'perdeu_vaga':
      return `Perdeu a janela das ${hora(c.cota?.janelaInicio)}`
  }
}

/**
 * Fila de atendimento por COTA (viagem), não por caminhão: no carrossel o mesmo caminhão ocupa mais de um lugar
 * (ex.: 1º agora e 42º na volta, depois do ciclo). Quem está mais perto de descarregar vem primeiro (terminal → pátio →
 * estrada → liberado → sem cota); viagens futuras entram como "liberado", pela janela. Concluídos saem da fila.
 */
const RANK_FILA: Record<StatusCaminhao, number> = {
  descarregando: 0,
  chamado: 1,
  triado: 1,
  em_triagem: 2,
  no_patio: 2,
  atrasado: 3,
  a_caminho: 3,
  liberado: 4,
  retornando: 4,
  na_fila_empresa: 5,
  perdeu_vaga: 6,
  concluido: 99,
}
export type LugarNaFila = {
  c: Caminhao
  /** Janela da viagem (null = ainda sem cota hoje). */
  janela: string | null
  /** Nº da viagem no dia (carrossel: 2ª, 3ª…) e total de viagens do caminhão. */
  viagem: number
  viagens: number
  /** É a viagem que ele está fazendo agora. */
  atual: boolean
}
export function ordemDaFila(cams: Caminhao[]) {
  const lugares: (LugarNaFila & { rank: number })[] = []
  for (const c of cams) {
    const proximas = c.cotas.filter((x) => x.status === 'atribuida')
    if (!proximas.length) {
      if (c.status === 'na_fila_empresa' || c.status === 'perdeu_vaga') lugares.push({ c, janela: null, viagem: 0, viagens: c.cotas.length, atual: true, rank: RANK_FILA[c.status] })
      continue
    }
    proximas.forEach((x, i) => {
      const atual = i === 0 && c.status !== 'retornando'
      lugares.push({ c, janela: x.janelaInicio, viagem: c.cotas.indexOf(x) + 1, viagens: c.cotas.length, atual, rank: atual ? RANK_FILA[c.status] : RANK_FILA.liberado })
    })
  }
  const t = (l: LugarNaFila) => (l.janela ? +new Date(l.janela) : Infinity)
  return lugares.sort((a, b) => a.rank - b.rank || t(a) - t(b) || a.c.id - b.c.id)
}

/** Hash curto de uma lista de ids: muda quando o conjunto de caminhões desenhados muda. */
export function chaveIds(ids: number[]) {
  let h = 5381
  for (const id of ids) h = ((h * 33) ^ id) >>> 0
  return h.toString(36)
}

/**
 * Cor da rota de cada transportadora (o mapa separa as rotas por quem faz). Fora das cores de status para não
 * confundir com o disco do caminhão; a ordem segue o id, então a cor de cada uma não muda entre telas.
 */
const PALETA_ROTAS = ['#276ef1', '#d6336c', '#f08c00', '#0c8599', '#7048e8', '#2f9e44', '#a61e4d', '#1864ab']
export function coresDasTransportadoras(ts: { id: number }[]) {
  return new Map([...ts].sort((a, b) => a.id - b.id).map((t, i) => [t.id, PALETA_ROTAS[i % PALETA_ROTAS.length]]))
}
export const COR_SEM_TRANSPORTADORA = '#545454'
