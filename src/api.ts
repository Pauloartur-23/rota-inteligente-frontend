// Tipos do que o backend devolve (GET /api/mapa/estado e eventos do Socket.IO) e um fetch fino.

export type StatusCaminhao =
  | 'na_fila_empresa'
  | 'liberado'
  | 'a_caminho'
  | 'atrasado'
  | 'no_patio'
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
  navios: Navio[]
  empresas: Empresa[]
  caminhoes: Caminhao[]
  linhas: LngLat[][]
  semSistema: { saida: string; fila: number[] }
}

type CamposDinamicos = 'id' | 'status' | 'statusDesde' | 'lat' | 'lng' | 'heading' | 'progresso' | 'horaSaidaReal' | 'horaChegadaPatio' | 'esperaPatioMin'
export type AtualizacaoEstado = {
  agora: string
  terminais: Pick<Terminal, 'id' | 'status' | 'motivoPausa' | 'pausaAte'>[]
  caminhoes: Pick<Caminhao, CamposDinamicos>[]
  rotasMudaram: boolean
}

export type Alerta = { id: number; hora: string; tipo: string; descricao: string }
export type Incidente = { lat: number; lng: number; descricao: string; atrasoMin: number; via: string }

// Token da sessão (login). shortcut: localStorage fica exposto a XSS; trocar por cookie httpOnly antes de produção.
const CHAVE_TOKEN = 'rota-token'
export const lerToken = () => {
  try {
    return localStorage.getItem(CHAVE_TOKEN)
  } catch {
    return null
  }
}
export const guardarToken = (t: string | null) => {
  try {
    if (t) localStorage.setItem(CHAVE_TOKEN, t)
    else localStorage.removeItem(CHAVE_TOKEN)
  } catch {}
}

async function requisicao<T>(metodo: 'GET' | 'POST' | 'PATCH' | 'DELETE', caminho: string, corpo?: unknown): Promise<T> {
  const token = lerToken()
  const r = await fetch(`/api${caminho}`, {
    method: metodo,
    headers: {
      ...(corpo === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j as { erro?: string }).erro ?? `O servidor respondeu ${r.status}`)
  return j as T
}

export const api = {
  get: <T>(caminho: string) => requisicao<T>('GET', caminho),
  post: <T>(caminho: string, corpo: unknown = {}) => requisicao<T>('POST', caminho, corpo),
  patch: <T>(caminho: string, corpo: unknown) => requisicao<T>('PATCH', caminho, corpo),
  del: <T>(caminho: string) => requisicao<T>('DELETE', caminho),
}

// Área da transportadora (GET /api/transportadora/...)
export type Viagem = {
  id: number
  placa: string
  motorista: string
  motoristaId: number | null
  status: StatusCaminhao
  statusDesde: string | null
  cliente: string
  clienteId: number
  clienteTipo: string
  clienteCidade: string
  capacidadeToneladas: number
  origem: string
  navio: { id: number; nome: string; tipoOperacao: 'exportacao' | 'importacao'; produto: string } | null
  toneladas: number
  janelaInicio: string | null
  janelaFim: string | null
  saidaSugerida: string | null
  saidaReal: string | null
  chegadaPatio: string | null
  chegadaPrevista: string | null
  distanciaKm: number | null
  tempoComTransitoMin: number | null
  atrasoTransitoMin: number | null
  esperaPatioMin: number | null
}
export type Viagens = { agora: string; viagens: Viagem[] }
export type SituacaoMotorista = 'livre' | 'escalado' | 'em_viagem' | 'no_porto'
export type Membro = {
  id: number
  nome: string
  email: string
  perfil: 'operador' | 'motorista'
  dados: DadosMembro
  criadoEm: string
  situacao: SituacaoMotorista
  caminhao: { id: number; placa: string; status: StatusCaminhao } | null
  viagens: number
  concluidas: number
  pontuais: number
  chegaram: number
}
export type AlertaTransp = { id: number; hora: string; tipo: string; descricao: string }
export type Veiculo = { id: number; placa: string; tipo: string; capacidadeToneladas: number; criadoEm: string }
export type Atividade = { id: number; usuarioNome: string; descricao: string; criadoEm: string }
export type DadosMembro = {
  cpf?: string
  nascimento?: string
  telefone?: string
  cidade?: string
  cnh?: string
  cnhCategoria?: string
  cnhValidade?: string
  ear?: boolean
  toxicologicoValidade?: string
  mopp?: boolean
  moppValidade?: string
  funcao?: string
  turno?: string
}
export type PedidoEquipe = { id: number; perfil: 'motorista' | 'operador'; nome: string; email: string; dados: DadosMembro; criadoEm: string }
export type Pedido = {
  id: number
  codigo: string
  cliente: string
  tipoOperacao: 'exportacao' | 'importacao'
  produto: string
  toneladas: number
  origem: string
  navio: string | null
  prazo: string | null
  criadoEm: string
  dividido: number
  falta: number
  status: 'aberto' | 'em_planejamento' | 'planejado'
  caminhoes?: number
  cargas?: { id: number; placa: string; toneladas: number; data: string | null; motorista: { id: number; nome: string } | null }[]
}
