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
  | 'retornando'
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
  transportadoraId: number | null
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
  /** Todas as cotas do dia (viagens). No carrossel são várias: o caminhão ocupa mais de um lugar na fila. */
  cotas: { id: number; janelaInicio: string; horaSaidaSugerida: string | null; status: 'atribuida' | 'usada' | 'expirada' }[]
  carrossel: boolean
  /** Índice em `linhas` do caminho triagem → garagem (volta da última viagem), ou null. */
  garagem: number | null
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
  triagemId: number | null
  /** 2º trecho do trajeto: triagem → terminal, em [lng, lat] (o 1º é a rota de cada caminhão) */
  caminhoTriagem: LngLat[]
}

export type EstadoVaga = 'disponivel' | 'pausada' | 'indisponivel'
export type Triagem = {
  id: number
  nome: string
  endereco: string
  lat: number
  lng: number
  raioKm: number
  vagasPatio: number
  atendimentosSimultaneos: number
  vagas: EstadoVaga[]
}
export type Ponto = { nome: string; lat: number; lng: number }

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
  /** Milissegundos reais por minuto simulado (ritmo das atualizações). */
  msPorMinuto: number
  provedor: ProvedorRotas
  porto: Ponto
  triagens: Triagem[]
  br280: LngLat[]
  terminais: Terminal[]
  navios: Navio[]
  empresas: Empresa[]
  transportadoras: { id: number; nome: string; cidade: string; lat: number | null; lng: number | null }[]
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

// ---------- Porto e terminal (GET /api/porto/painel e CRUD /api/transportadoras) ----------

export type Transportadora = {
  id: number
  nome: string
  cnpj: string
  rntrc: string
  cidade: string
  telefone: string
  email: string
  caminhoes: number
  cotas: { terminalId: number; quantidade: number }[]
}

/** Uma viagem do pedido; `atual` = é a viagem que o caminhão está fazendo agora (o status ao vivo vale). */
/** GET /api/pedidos/:codigo: o pedido do cliente e as viagens (cotas) dos caminhões dele. */
export type PedidoCliente = {
  codigo: string
  empresa: string
  terminal: string
  navio: { nome: string; produto: string; tipoOperacao: 'exportacao' | 'importacao'; status: string; previsaoAtracacao: string }
  toneladasNoNavio: number
  toneladasFeitas: number
  viagens: { caminhaoId: number; placa: string; janelaInicio: string; janelaFim: string; status: 'atribuida' | 'usada' | 'expirada' }[]
}

export type CaminhaoDoPedido = { id: number; placa: string; status: StatusCaminhao; transportadoraId: number | null; atual: boolean }
export type Painel = {
  terminais: {
    id: number
    nome: string
    organizacaoId: number | null
    triagemId: number | null
    status: 'operando' | 'pausado'
    motivoPausa: string | null
    capacidadeDescargaPorHora: number
    vagasPatio: number
    cotaDiaria: number
    cotasHoje: number
    semCaminhao: number
    distribuicao: { transportadoraId: number; quantidade: number; usadasHoje: number }[]
  }[]
  navios: {
    id: number
    nome: string
    terminalId: number
    tipoOperacao: 'exportacao' | 'importacao'
    produto: string
    status: string
    previsaoAtracacao: string
    toneladasTotais: number
    toneladasFeitas: number
    pedidos: { empresaId: number; codigo: string | null; empresa: string; tipo: string; toneladasNoNavio: number; toneladasFeitas: number; caminhoes: CaminhaoDoPedido[] }[]
  }[]
}

// ---------- Locais e trajeto (GET /api/locais, PUT /api/locais/:tipo/:id, POST /api/rotas/trajeto) ----------

type Local = { id: number; nome: string; endereco: string; lat: number; lng: number; organizacaoId: number | null }
export type Locais = {
  porto: Ponto
  terminais: (Local & { triagemId: number | null })[]
  triagens: (Local & { raioKm: number; vagasPatio: number; terminais: number })[]
  transportadoras: (Omit<Local, 'lat' | 'lng'> & { cidade: string; lat: number | null; lng: number | null })[]
}

export type Trajeto = {
  provedor: ProvedorRotas['provedor']
  terminal: Ponto & { id: number }
  triagem: Ponto & { raioKm: number }
  trechos: { de: 'origem' | 'triagem'; ate: 'triagem' | 'terminal'; distanciaKm: number; tempoMin: number | null; atrasoTransitoMin: number; polyline: LngLat[] }[]
  saidaSugerida: string
  chegadaTriagem: string
}

export type ResultadoGeo = { nome: string; lat: number; lng: number }

async function requisicao<T>(metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', caminho: string, corpo?: unknown): Promise<T> {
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
  // status junto do erro: quem chama distingue "sem login" (401) de servidor fora do ar (5xx)
  if (!r.ok) throw Object.assign(new Error((j as { erro?: string }).erro ?? `O servidor respondeu ${r.status}`), { status: r.status })
  return j as T
}

export const api = {
  get: <T>(caminho: string) => requisicao<T>('GET', caminho),
  post: <T>(caminho: string, corpo: unknown = {}) => requisicao<T>('POST', caminho, corpo),
  put: <T>(caminho: string, corpo: unknown = {}) => requisicao<T>('PUT', caminho, corpo),
  patch: <T>(caminho: string, corpo: unknown = {}) => requisicao<T>('PATCH', caminho, corpo),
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
  pesoKg: number
  comprimentoM: number
  carrossel: boolean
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
export type Pedido = {
  id: number
  codigo: string | null
  codigoCliente?: string | null
  terminal?: string | null
  operador?: { id: number; nome: string } | null
  operadorId?: number | null
  horasPorVolta?: number | null
  viagens?: number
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
  cargas?: {
    id: number
    placa: string
    toneladas: number
    voltas: number
    data: string | null
    motorista: { id: number; nome: string } | null
    // cada volta já calculada (com placa e motorista): saída, chegada, janela no terminal e lugar na fila
    agendamentos?: { id: number; volta: number; saidaSugerida: string; chegadaPrevista: string; janelaInicio: string; janelaFim: string; distanciaKm: number; provedor: string; fila: { posicao: number; total: number } }[]
  }[]
}

/** Pedido visto pelo cliente e pelo terminal: nasce "aguardando" e o terminal libera (gera o PED) ou recusa. */
export type PedidoDoCliente = {
  id: number
  codigo: string | null
  codigoCliente: string | null
  status: 'aguardando' | 'liberado' | 'recusado'
  motivoRecusa: string | null
  cliente: string
  tipoOperacao: 'exportacao' | 'importacao'
  produto: string
  toneladas: number
  navio: string | null
  origem: string
  prazo: string | null
  terminal: string | null
  transportadora: string | null
  criadoEm: string
  liberadoEm: string | null
  cargas: { toneladas: number; voltas: number; agendamentos: { chegadaPrevista: string }[] }[]
}
