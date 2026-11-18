import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api, guardarToken, lerToken } from '../api'

export type Perfil = 'admin' | 'cliente' | 'transportadora' | 'terminal' | 'triagem' | 'operador' | 'motorista'
export type Usuario = { id: number; nome: string; email: string; perfil: Perfil; organizacao: { id: number; nome: string; tipo: string } | null }

/** Página inicial de cada perfil depois do login. */
export const inicioDo = (p: Perfil) =>
  p === 'admin' ? '/porto' : p === 'terminal' ? '/terminal' : p === 'triagem' ? '/triagem' : p === 'cliente' ? '/cliente' : p === 'transportadora' ? '/equipe' : '/conta'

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

  return { usuario, carregar, entrar, sair, renomear }
})
