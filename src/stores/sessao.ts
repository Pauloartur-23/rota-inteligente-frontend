import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api, guardarToken, lerToken } from '../api'

export type Perfil = 'admin' | 'cliente' | 'transportadora' | 'terminal' | 'triagem' | 'operador' | 'motorista'
export type InfoPerfil = { telefone?: string; cargo?: string; cidade?: string; sobre?: string }
export type Usuario = {
  id: number
  nome: string
  email: string
  perfil: Perfil
  organizacao: { id: number; nome: string; tipo: string } | null
  foto?: string | null
  info?: InfoPerfil
}

/** Página inicial de cada perfil depois do login. */
export const inicioDo = (p: Perfil) =>
  ({ admin: '/porto', terminal: '/terminal', triagem: '/triagem', cliente: '/cliente', transportadora: '/transportadora', operador: '/operador', motorista: '/motorista' } as Record<string, string>)[p] ?? '/conta'

/** Transportadora faz tudo na área dela; o operador vê e atribui motoristas, sem cadastrar nem apagar. */
export const podeGerir = (u: Usuario | null) => u?.perfil === 'transportadora'

export const useSessao = defineStore('sessao', () => {
  const usuario = ref<Usuario | null>(null)
  // A nav e o guard do router chamam ao mesmo tempo: os dois esperam a mesma requisição
  let carregando: Promise<Usuario | null> | null = null

  /**
   * Quem está logado. Só o 401 (sessão inválida) apaga o login: com o backend fora do ar (reiniciando, rede caiu)
   * tenta de novo por ~16 s e, se ainda não responder, mantém o login e deixa a próxima navegação tentar outra vez.
   */
  function carregar() {
    carregando ??= (async () => {
      if (!lerToken()) return (usuario.value = null)
      for (let tentativa = 1; ; tentativa++) {
        try {
          return (usuario.value = await api.get<Usuario>('/auth/eu'))
        } catch (e) {
          if ((e as { status?: number }).status === 401) {
            guardarToken(null)
            return (usuario.value = null)
          }
          if (tentativa >= 8) {
            carregando = null
            return usuario.value
          }
          await new Promise((r) => setTimeout(r, 2000))
        }
      }
    })()
    return carregando
  }

  async function entrar(email: string, senha: string) {
    const r = await api.post<{ token: string; usuario: Usuario }>('/auth/login', { email, senha })
    guardarToken(r.token)
    usuario.value = r.usuario
    carregando = Promise.resolve(r.usuario)
    return r.usuario
  }

  /** Versão de teste (MODO_DEMO no backend): entra no perfil sem senha. */
  async function entrarDemo(perfil: Perfil) {
    const r = await api.post<{ token: string; usuario: Usuario }>('/demo/entrar', { perfil })
    guardarToken(r.token)
    return r.usuario
  }

  async function sair() {
    await api.post('/auth/sair').catch(() => {})
    guardarToken(null)
    usuario.value = null
    carregando = Promise.resolve(null)
  }

  /** Minha conta: troca o nome (a senha é trocada direto pela API, sem mudar a sessão daqui). */
  async function renomear(nome: string) {
    usuario.value = await api.patch<Usuario>('/auth/eu', { nome })
  }

  /** Nome, contato, "sobre" e foto (data URL; null tira). Só os campos enviados mudam. */
  async function atualizarPerfil(dados: Partial<InfoPerfil & { nome: string; foto: string | null }>) {
    usuario.value = await api.patch<Usuario>('/auth/eu', dados)
  }

  return { usuario, carregar, entrar, entrarDemo, sair, renomear, atualizarPerfil }
})
