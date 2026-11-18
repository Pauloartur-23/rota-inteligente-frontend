import { defineStore } from 'pinia'
import { io, type Socket } from 'socket.io-client'
import { ref, shallowRef } from 'vue'
import { type AtualizacaoEstado, api, type EstadoMapa } from '../api'

/** Estado da operação vindo do backend: carga inicial por HTTP, depois tudo em tempo real pelo Socket.IO. */
export const useOperacao = defineStore('operacao', () => {
  // shallowRef: as polylines têm milhares de pontos; o estado é trocado inteiro, nunca mutado por dentro
  const estado = shallowRef<EstadoMapa | null>(null)
  const erro = ref<string | null>(null)

  let socket: Socket | null = null
  let carregando: Promise<void> | null = null

  function carregar() {
    carregando ??= api
      .get<EstadoMapa>('/mapa/estado')
      .then((e) => {
        estado.value = e
        erro.value = null
      })
      .catch((e: Error) => {
        erro.value = e.message
      })
      .finally(() => {
        carregando = null
      })
    return carregando
  }

  function aplicar(u: AtualizacaoEstado) {
    const e = estado.value
    if (!e) return
    if (u.rotasMudaram) {
      void carregar() // janelas e rotas recalculadas (ou dia recomeçado): busca o estado completo
      return
    }
    const cams = new Map(u.caminhoes.map((c) => [c.id, c]))
    const terms = new Map(u.terminais.map((t) => [t.id, t]))
    const trias = new Map(u.triagens.map((t) => [t.id, t]))
    estado.value = {
      ...e,
      relogio: { ...e.relogio, agora: u.agora }, // o relógio anda junto com os caminhões
      caminhoes: e.caminhoes.map((c) => ({ ...c, ...cams.get(c.id) })),
      terminais: e.terminais.map((t) => ({ ...t, ...terms.get(t.id) })),
      triagens: e.triagens.map((t) => ({ ...t, ...trias.get(t.id) })),
    }
  }

  function conectar() {
    if (socket) return
    void carregar()
    // Em produção (Vercel) o tempo real vai direto ao backend (Render): a Vercel repassa /api, mas não WebSocket.
    // Sem VITE_SOCKET_URL (desenvolvimento) usa o mesmo endereço, e o proxy do Vite leva ao backend.
    socket = import.meta.env.VITE_SOCKET_URL ? io(import.meta.env.VITE_SOCKET_URL, { transports: ['websocket', 'polling'] }) : io()
    socket.on('connect', () => void carregar())
    socket.on('state:update', aplicar)
  }

  // Só as telas do app usam este store (o site público não), então conecta na primeira vez que alguma o pede.
  // Antes quem conectava era a página /mapa, que não existe mais.
  conectar()

  return { estado, erro, carregar, conectar }
})
