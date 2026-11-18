// Uma volta de pedido passando pelos controles (triagem e terminal).
export type Passagem = {
  id: number
  volta: number
  status: 'agendado' | 'na_triagem' | 'liberado' | 'no_terminal' | 'concluido'
  placa: string
  motorista: string | null
  pedido: string | null
  cliente: string
  produto: string
  tipoOperacao: string
  toneladas: number
  chegadaPrevista: string
  janelaInicio: string
  codigoAcesso: string
  entradaTriagemEm: string | null
  liberadoTriagemEm: string | null
}
export const ETAPAS: Record<Passagem['status'], string> = {
  agendado: 'A caminho',
  na_triagem: 'Na triagem',
  liberado: 'Liberado',
  no_terminal: 'No terminal',
  concluido: 'Descarregado',
}
