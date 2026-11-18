// Tipos do que o backend devolve (GET /api/mapa/estado e eventos do Socket.IO) e um fetch fino.

export type StatusCaminhao =
  | 'na_fila_empresa'
  | 'liberado'
  | 'a_caminho'
  | 'atrasado'
  | 'no_patio'
  | 'em_triagem'
  | 'triado'
  | 'chamado'
  | 'descarregando'
  | 'concluido'
  | 'perdeu_vaga'

export type Relogio = { agora: string; rodando: boolean; tempoReal: boolean }
export type ProvedorRotas = { provedor: 'tomtom' | 'osrm' | 'demo'; semTransito: boolean; tomtom: boolean }
export type Trecho = { i0: number; i1: number; cor: 'verde' | 'amarelo' | 'vermelho' }
export type LngLat = [number, number]

export type Caminhao = {
  id: number
  placa: string
  empresaId: number
  terminalId: number
  triagemId: number | null
  vagaTriagem: number | null
  navioId: number | null
  origemNome: string
  status: StatusCaminhao
  statusDesde: string | null
  lat: number
  lng: number
  heading: number
  progresso: number
  horaSaidaReal: string | null
  horaChegadaPatio: string | null
  esperaPatioMin: number | null
  cota: { janelaInicio: string; janelaFim: string; horaSaidaSugerida: string | null; status: string } | null
  rota: {
    linha: number
    trechos: Trecho[]
    provedor: ProvedorRotas['provedor']
    distanciaKm: number
    tempoSemTransitoMin: number
    tempoComTransitoMin: number
    atrasoTransitoMin: number
    chegadaPrevista: string
  } | null
}

export type Terminal = {
  id: number
  nome: string
  lat: number
  lng: number
  status: 'operando' | 'pausado'
  motivoPausa: string | null
  pausaAte: string | null
  capacidadeDescargaPorHora: number
  vagasPatio: number
}

export type EstadoVaga = 'disponivel' | 'pausada' | 'indisponivel'
export type Triagem = { id: number; nome: string; lat: number; lng: number; raioKm: number; atendimentosSimultaneos: number; vagas: EstadoVaga[] }

export type Navio = {
  id: number
  nome: string
  terminalId: number
  tipoOperacao: 'exportacao' | 'importacao'
  produto: string
  status: string
  empresaIds: number[]
}

export type Empresa = { id: number; nome: string; tipo: string; cidade: string; lat: number; lng: number }

export type EstadoMapa = {
  relogio: Relogio
  provedor: ProvedorRotas
  patio: { nome: string; lat: number; lng: number; raioKm: number }
  br280: LngLat[]
  terminais: Terminal[]
  triagens: Triagem[]
  navios: Navio[]
  empresas: Empresa[]
  caminhoes: Caminhao[]
  linhas: LngLat[][]
  semSistema: { saida: string; fila: number[] }
}

type CamposDinamicos = 'id' | 'status' | 'statusDesde' | 'lat' | 'lng' | 'heading' | 'progresso' | 'horaSaidaReal' | 'horaChegadaPatio' | 'esperaPatioMin' | 'vagaTriagem'
export type AtualizacaoEstado = {
  agora: string
  terminais: Pick<Terminal, 'id' | 'status' | 'motivoPausa' | 'pausaAte'>[]
  triagens: Pick<Triagem, 'id' | 'vagas'>[]
  caminhoes: Pick<Caminhao, CamposDinamicos>[]
  rotasMudaram: boolean
}

export type Alerta = { id: number; hora: string; tipo: string; descricao: string }
export type Incidente = { lat: number; lng: number; descricao: string; atrasoMin: number; via: string }

async function requisicao<T>(metodo: 'GET' | 'POST', caminho: string, corpo?: unknown): Promise<T> {
  const r = await fetch(`/api${caminho}`, {
    method: metodo,
    headers: corpo === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j as { erro?: string }).erro ?? `O servidor respondeu ${r.status}`)
  return j as T
}

export const api = {
  get: <T>(caminho: string) => requisicao<T>('GET', caminho),
  post: <T>(caminho: string, corpo: unknown = {}) => requisicao<T>('POST', caminho, corpo),
}
