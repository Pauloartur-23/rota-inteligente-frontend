import { ref } from 'vue'
import { api } from './api'

// Se a IA (DeepSeek) está ligada no servidor: sem a chave, os botões de IA nem aparecem.
const ligada = ref<boolean | null>(null)
let pedido: Promise<void> | null = null
export function useIA() {
  pedido ??= api
    .get<{ ligada: boolean }>('/ia/status')
    .then((r) => void (ligada.value = r.ligada))
    .catch(() => void (ligada.value = false))
  return { ligada }
}
