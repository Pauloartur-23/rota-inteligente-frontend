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
    case 'concluido':
      return `Concluído às ${hora(c.statusDesde)}`
    case 'perdeu_vaga':
      return `Perdeu a janela das ${hora(c.cota?.janelaInicio)}`
  }
}
