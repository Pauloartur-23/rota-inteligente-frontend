// Placeholders dos cards da landing (hero e painéis de cada perfil). Troque o conteúdo aqui.

export const HERO_CARDS = [
  { rotulo: '1. Espera na origem', tom: '#dfe3e8' },
  { rotulo: '2. Cota por capacidade real', tom: '#d9e2ec' },
  { rotulo: '3. Rota com trânsito em tempo real', tom: '#e3ecf5' },
  { rotulo: '4. Saia às 08:36 + QR Code', tom: '#dde3dd' },
  { rotulo: '5. Choveu? Tudo reagendado na hora', tom: '#d8dde4' },
]

// ---------- "Uma interface para cada um": uma página por perfil ----------

/** Desenho do conteúdo de cada card (placeholder visual; o texto vem de `titulo`). */
export type TipoCard = 'hora' | 'mapa' | 'qr' | 'alerta' | 'lista' | 'donut' | 'barras' | 'chave' | 'status' | 'numero'
export type CardPainel = { rotulo: string; titulo: string; tipo: TipoCard }

type Rect = { x: number; y: number; w: number; h: number; tilt?: number }
export type Layout = { r: number; slots: [Rect, Rect, Rect, Rect] }

// Formatos do painel (1100×425 px). O slot 1 é sempre o maior: nele vai o card principal do perfil.
export const LAYOUTS = {
  // Sobrepostos, os das pontas inclinados.
  leque: {
    r: 32,
    slots: [
      { x: 35, y: 88, w: 213, h: 282, tilt: 14 },
      { x: 270, y: 45, w: 555, h: 330 },
      { x: 738, y: 118, w: 240, h: 177 },
      { x: 895, y: 135, w: 210, h: 210, tilt: -14 },
    ],
  },
  // Bento: principal grande à esquerda, um alto no meio, dois empilhados à direita.
  grade: {
    r: 32,
    slots: [
      { x: 585, y: 25, w: 220, h: 375 },
      { x: 25, y: 25, w: 540, h: 375 },
      { x: 825, y: 25, w: 250, h: 190 },
      { x: 825, y: 235, w: 250, h: 165 },
    ],
  },
  // Lado a lado, centralizados na vertical.
  linha: {
    r: 32,
    slots: [
      { x: 18, y: 62, w: 210, h: 300 },
      { x: 246, y: 42, w: 360, h: 340 },
      { x: 624, y: 82, w: 230, h: 260 },
      { x: 872, y: 72, w: 210, h: 280 },
    ],
  },
  // Principal no centro e os outros por cima das bordas.
  destaque: {
    r: 32,
    slots: [
      { x: 60, y: 145, w: 210, h: 260, tilt: 8 },
      { x: 225, y: 40, w: 650, h: 345 },
      { x: 810, y: 20, w: 240, h: 180 },
      { x: 840, y: 220, w: 210, h: 190, tilt: -8 },
    ],
  },
} satisfies Record<string, Layout>

export type PerfilId = 'motorista' | 'transportadora' | 'cliente' | 'porto'

// Cada perfil: o formato do painel e os 4 cards (na ordem dos slots; o índice 1 é o principal).
export const PAINEIS: Record<PerfilId, { layout: keyof typeof LAYOUTS; cards: [CardPainel, CardPainel, CardPainel, CardPainel] }> = {
  motorista: {
    layout: 'leque',
    cards: [
      { rotulo: 'Hora de sair', titulo: 'Saia às 08:36', tipo: 'hora' },
      { rotulo: 'Rota com trânsito', titulo: 'BR-280 → Porto SFS', tipo: 'mapa' },
      { rotulo: 'Guarita', titulo: 'Gate QR Code', tipo: 'qr' },
      { rotulo: 'Choveu?', titulo: 'Novo horário de saída', tipo: 'alerta' },
    ],
  },
  transportadora: {
    layout: 'grade',
    cards: [
      { rotulo: 'Por status', titulo: 'Caminhões por status', tipo: 'status' },
      { rotulo: 'Frota ao vivo', titulo: 'Caminhões na rota', tipo: 'mapa' },
      { rotulo: 'Fila', titulo: 'Ordem da fila FIFO', tipo: 'lista' },
      { rotulo: 'Janelas', titulo: 'Janelas de 1 hora', tipo: 'barras' },
    ],
  },
  cliente: {
    layout: 'linha',
    cards: [
      { rotulo: 'Cotas', titulo: 'Cotas recebidas', tipo: 'numero' },
      { rotulo: 'Saldo no navio', titulo: 'Cargo balance', tipo: 'donut' },
      { rotulo: 'Próximo navio', titulo: 'Navios programados', tipo: 'lista' },
      { rotulo: 'Transparência', titulo: 'Como a cota foi calculada', tipo: 'barras' },
    ],
  },
  porto: {
    layout: 'destaque',
    cards: [
      { rotulo: 'Pausa por chuva', titulo: 'Pausar terminal', tipo: 'chave' },
      { rotulo: 'Terminal', titulo: 'Terminal control', tipo: 'mapa' },
      { rotulo: 'Pátio', titulo: 'Ocupação do pátio', tipo: 'barras' },
      { rotulo: 'Navios', titulo: 'Navios atracados', tipo: 'numero' },
    ],
  },
}

/** Ordem de entrada dos slots: o principal primeiro. */
export const ORDEM_ENTRADA = [1, 0, 2, 3]
