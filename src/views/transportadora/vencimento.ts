/** Situação de um documento com validade (aaaa-mm-dd): em dia, vence em até 30 dias ou vencido. */
export function vencimento(iso?: string) {
  if (!iso) return null
  const dias = Math.ceil((+new Date(iso + 'T23:59:59') - Date.now()) / 86_400_000)
  return {
    data: new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR'),
    dias,
    estado: dias < 0 ? ('vencido' as const) : dias <= 30 ? ('vence' as const) : ('ok' as const),
    aviso: dias < 0 ? 'vencido' : dias <= 30 ? `vence em ${dias} dia${dias === 1 ? '' : 's'}` : '',
  }
}

export const cpfFormatado = (c?: string) => (c && c.length === 11 ? `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}` : (c ?? '—'))
