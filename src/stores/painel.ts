import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { api, type Painel, type Transportadora } from '../api'
import { useSessao } from './sessao'

/** Dados do porto e do terminal fora do mapa: cotas, pedidos, navios e transportadoras. */
export const usePainel = defineStore('painel', () => {
  const painel = shallowRef<Painel | null>(null)
  const transportadoras = shallowRef<Transportadora[]>([])
  const erro = ref<string | null>(null)
  const terminalId = ref<number | null>(null)

  async function carregar() {
    try {
      const [p, t] = await Promise.all([api.get<Painel>('/porto/painel'), api.get<Transportadora[]>('/transportadoras')])
      painel.value = p
      transportadoras.value = t
      // usuário do terminal fica no terminal dele; o admin escolhe (começa no primeiro)
      const org = useSessao().usuario?.perfil === 'terminal' ? useSessao().usuario?.organizacao?.id : undefined
      if (org) terminalId.value = p.terminais.find((t) => t.organizacaoId === org)?.id ?? null
      else terminalId.value ??= p.terminais[0]?.id ?? null
      erro.value = null
    } catch (e) {
      erro.value = (e as Error).message
    }
  }

  // Progresso dos navios e dos caminhões muda a cada minuto simulado (1 s): 5 s basta para o painel
  let timer: number | undefined
  let usuarios = 0
  function acompanhar() {
    if (usuarios++ === 0) {
      void carregar()
      timer = window.setInterval(carregar, 5000)
    }
    return () => {
      if (--usuarios === 0) clearInterval(timer)
    }
  }

  const terminal = computed(() => painel.value?.terminais.find((t) => t.id === terminalId.value) ?? null)
  const nomeTransportadora = computed(() => new Map(transportadoras.value.map((t) => [t.id, t.nome])))

  return { painel, transportadoras, erro, terminalId, terminal, nomeTransportadora, carregar, acompanhar }
})
