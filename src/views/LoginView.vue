<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { inicioDo, useSessao } from '../stores/sessao'

const sessao = useSessao()
const rota = useRoute()
const router = useRouter()
const email = ref('')
const senha = ref('')
const erro = ref('')
const enviando = ref(false)

async function entrar() {
  erro.value = ''
  enviando.value = true
  try {
    const u = await sessao.entrar(email.value, senha.value)
    const volta = typeof rota.query.volta === 'string' && rota.query.volta.startsWith('/') ? rota.query.volta : null
    router.push(volta ?? inicioDo(u.perfil))
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <main class="pagina-simples">
    <h1>Entrar</h1>
    <form @submit.prevent="entrar">
      <label>Email <input v-model="email" type="email" autocomplete="username" required /></label>
      <label>Senha <input v-model="senha" type="password" autocomplete="current-password" required /></label>
      <p v-if="erro" role="alert" class="erro">{{ erro }}</p>
      <button :disabled="enviando">{{ enviando ? 'Entrando…' : 'Entrar' }}</button>
    </form>
    <p>Ainda não tem acesso? <RouterLink to="/cadastro">Pedir cadastro</RouterLink></p>
  </main>
</template>
