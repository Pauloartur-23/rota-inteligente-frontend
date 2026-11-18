import { readSheet } from 'read-excel-file/browser'

// Leitura de planilha (CSV ou Excel) para importar motoristas e operadores em lote.
// As colunas são reconhecidas pelo título, sem acento e sem diferença de maiúsculas.

type Coluna = { titulo: string; chave: string; exemplo: string }
export const COLUNAS: Record<'motorista' | 'operador', Coluna[]> = {
  motorista: [
    { titulo: 'Nome', chave: 'nome', exemplo: 'João da Silva' },
    { titulo: 'Email', chave: 'email', exemplo: 'joao@exemplo.com' },
    { titulo: 'CPF', chave: 'cpf', exemplo: '529.982.247-25' },
    { titulo: 'Nascimento', chave: 'nascimento', exemplo: '15/03/1985' },
    { titulo: 'Telefone', chave: 'telefone', exemplo: '(47) 99999-0000' },
    { titulo: 'CNH', chave: 'cnh', exemplo: '01234567890' },
    { titulo: 'Categoria', chave: 'cnhCategoria', exemplo: 'E' },
    { titulo: 'Validade CNH', chave: 'cnhValidade', exemplo: '20/05/2028' },
    { titulo: 'EAR', chave: 'ear', exemplo: 'Sim' },
    { titulo: 'Toxicologico', chave: 'toxicologicoValidade', exemplo: '10/01/2027' },
    { titulo: 'MOPP', chave: 'mopp', exemplo: 'Não' },
    { titulo: 'Validade MOPP', chave: 'moppValidade', exemplo: '' },
    { titulo: 'Cidade', chave: 'cidade', exemplo: 'Joinville' },
  ],
  operador: [
    { titulo: 'Nome', chave: 'nome', exemplo: 'Maria Souza' },
    { titulo: 'Email', chave: 'email', exemplo: 'maria@exemplo.com' },
    { titulo: 'CPF', chave: 'cpf', exemplo: '529.982.247-25' },
    { titulo: 'Telefone', chave: 'telefone', exemplo: '(47) 98888-0000' },
    { titulo: 'Funcao', chave: 'funcao', exemplo: 'Planejador de carga' },
    { titulo: 'Turno', chave: 'turno', exemplo: 'Integral' },
  ],
}
const DATAS = new Set(['nascimento', 'cnhValidade', 'toxicologicoValidade', 'moppValidade'])

const normal = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

/** dd/mm/aaaa, aaaa-mm-dd ou data do Excel → aaaa-mm-dd */
function data(v: unknown) {
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  const s = String(v ?? '').trim()
  const br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (br) return `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`
  return s.slice(0, 10)
}

/** CSV com vírgula ou ponto e vírgula e campos entre aspas. */
export function lerCsv(texto: string): string[][] {
  const t = texto.replace(/^﻿/, '')
  const sep = (t.split('\n')[0].match(/;/g)?.length ?? 0) >= (t.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ','
  const linhas: string[][] = []
  let linha: string[] = []
  let campo = ''
  let aspas = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') (campo += '"'), i++
      else if (c === '"') aspas = false
      else campo += c
    } else if (c === '"') aspas = true
    else if (c === sep) linha.push(campo), (campo = '')
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++
      linha.push(campo)
      if (linha.some((x) => x.trim())) linhas.push(linha)
      ;(linha = []), (campo = '')
    } else campo += c
  }
  linha.push(campo)
  if (linha.some((x) => x.trim())) linhas.push(linha)
  return linhas
}

/** Lê o arquivo e devolve uma lista de objetos com as chaves que o backend espera. */
export async function lerPlanilha(arquivo: File, perfil: 'motorista' | 'operador') {
  const nome = arquivo.name.toLowerCase()
  let linhas: unknown[][]
  if (nome.endsWith('.csv') || nome.endsWith('.txt')) linhas = lerCsv(await arquivo.text())
  else if (nome.endsWith('.xlsx')) linhas = (await readSheet(arquivo)) as unknown[][]
  else throw new Error('Use um arquivo .csv ou .xlsx (Excel).')
  if (linhas.length < 2) throw new Error('A planilha precisa do cabeçalho e de pelo menos uma linha.')
  const porTitulo = new Map(COLUNAS[perfil].flatMap((c) => [[normal(c.titulo), c.chave], [normal(c.chave), c.chave]]))
  const chaves = linhas[0].map((h) => porTitulo.get(normal(String(h ?? ''))) ?? null)
  if (!chaves.includes('nome') || !chaves.includes('email')) throw new Error('Não achei as colunas Nome e Email no cabeçalho. Use o modelo.')
  return linhas.slice(1).map((l) => {
    const o: Record<string, string> = {}
    chaves.forEach((k, i) => {
      if (!k) return
      const v = l[i]
      o[k] = DATAS.has(k) ? data(v) : String(v ?? '').trim()
    })
    return o
  })
}

/** Baixa o modelo em CSV (abre no Excel), com uma linha de exemplo. */
export function baixarModelo(perfil: 'motorista' | 'operador') {
  const cols = COLUNAS[perfil]
  const csv = [cols.map((c) => c.titulo), cols.map((c) => c.exemplo)].map((l) => l.map((c) => `"${c}"`).join(';')).join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
  a.download = `modelo-${perfil}s.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}
