import { onMounted, onUnmounted, ref } from 'vue'

/** Busca já e de novo a cada 30 s (a simulação muda o status dos caminhões a cada minuto simulado). */
export function useAtualizar<T>(buscar: () => Promise<T>, inicial: T) {
  const dados = ref(inicial)
  const erro = ref('')
  const carregando = ref(true)
  let timer: ReturnType<typeof setInterval> | undefined
  async function atualizar() {
    try {
      dados.value = await buscar()
      erro.value = ''
    } catch (e) {
      erro.value = (e as Error).message
    } finally {
      carregando.value = false
    }
  }
  onMounted(() => {
    atualizar()
    timer = setInterval(atualizar, 30_000)
  })
  onUnmounted(() => clearInterval(timer))
  return { dados, erro, carregando, atualizar }
}
