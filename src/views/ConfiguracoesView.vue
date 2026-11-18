<script setup lang="ts">
import { reactive, ref } from 'vue'
import { api } from '../api'

// Configurações de qualquer usuário logado: por enquanto, trocar a senha.
const f = reactive({ atual: '', nova: '', repetir: '' })
const erro = ref('')
const aviso = ref('')
const enviando = ref(false)

async function trocar() {
  erro.value = aviso.value = ''
  if (f.nova !== f.repetir) {
    erro.value = 'As duas senhas novas não são iguais.'
    return
  }
  enviando.value = true
  try {
    await api.post('/auth/senha', { atual: f.atual, nova: f.nova })
    aviso.value = 'Senha trocada. Nos outros aparelhos será preciso entrar de novo.'
    Object.assign(f, { atual: '', nova: '', repetir: '' })
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <main class="pagina-simples">
    <h1>Configurações</h1>
    <h2>Trocar senha</h2>
    <form @submit.prevent="trocar">
      <label>Senha atual <input v-model="f.atual" type="password" autocomplete="current-password" required /></label>
      <label>Senha nova (mínimo 8 caracteres) <input v-model="f.nova" type="password" autocomplete="new-password" minlength="8" required /></label>
      <label>Repita a senha nova <input v-model="f.repetir" type="password" autocomplete="new-password" minlength="8" required /></label>
      <p v-if="aviso" role="status">{{ aviso }}</p>
      <p v-if="erro" role="alert" class="erro">{{ erro }}</p>
      <button :disabled="enviando">{{ enviando ? 'Trocando…' : 'Trocar senha' }}</button>
    </form>
  </main>
</template>
