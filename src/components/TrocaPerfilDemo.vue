<script setup lang="ts">
// Versão de teste para a apresentação: troca de perfil num clique, sem senha. Só aparece com MODO_DEMO=1 no backend.
import { onMounted, ref } from 'vue'
import { api } from '../api'
import { inicioDo, type Perfil, useSessao } from '../stores/sessao'

const NOMES: Record<Perfil, string> = {
  admin: 'Porto (admin)',
  terminal: 'Terminal',
  triagem: 'Triagem',
  transportadora: 'Transportadora',
  operador: 'Operador',
  motorista: 'Motorista',
  cliente: 'Cliente',
}

const sessao = useSessao()
const perfis = ref<Perfil[]>([])
const aberto = ref(false)
const entrando = ref<Perfil | null>(null)
const falha = ref('')

onMounted(async () => {
  perfis.value = (await api.get<{ ativo: boolean; perfis: Perfil[] }>('/demo').catch(() => null))?.perfis ?? []
  sessao.carregar()
})

async function entrar(p: Perfil) {
  entrando.value = p
  falha.value = ''
  try {
    await sessao.entrarDemo(p)
    // recarrega a página: os dados do perfil anterior (painel, terminal escolhido) não ficam na memória
    location.assign(inicioDo(p))
  } catch (e) {
    falha.value = (e as Error).message
    entrando.value = null
  }
}
</script>

<template>
  <div v-if="perfis.length" class="fixed bottom-4 left-4 z-[1000] flex flex-col items-start gap-2 font-sans">
    <div v-if="aberto" class="w-64 rounded-2xl border border-amber-300 bg-white p-3 shadow-xl">
      <p class="text-[12px] leading-snug text-tinta-2">Versão de teste para apresentação. Clique para entrar como:</p>
      <div class="mt-2 grid grid-cols-2 gap-1.5">
        <button
          v-for="p in perfis"
          :key="p"
          type="button"
          :disabled="!!entrando"
          :aria-current="sessao.usuario?.perfil === p"
          class="rounded-lg border px-2 py-1.5 text-left text-[13px] font-medium transition-colors disabled:opacity-60"
          :class="sessao.usuario?.perfil === p ? 'border-tinta bg-tinta text-white' : 'border-borda bg-fundo-2 hover:bg-fundo-3'"
          @click="entrar(p)"
        >
          {{ entrando === p ? 'Entrando…' : NOMES[p] }}
        </button>
      </div>
      <p v-if="falha" class="mt-2 text-[12px] text-perigo" role="alert">{{ falha }}</p>
    </div>
    <button
      type="button"
      class="flex items-center gap-2 rounded-full border border-amber-400 bg-amber-100 px-3 py-1.5 text-[12px] font-semibold text-amber-900 shadow-md"
      :aria-expanded="aberto"
      @click="aberto = !aberto"
    >
      <span class="size-2 rounded-full bg-amber-500" aria-hidden="true" />
      VERSÃO DE TESTE · {{ sessao.usuario ? NOMES[sessao.usuario.perfil] : 'trocar perfil' }}
      <span aria-hidden="true">{{ aberto ? '▾' : '▴' }}</span>
    </button>
  </div>
</template>
