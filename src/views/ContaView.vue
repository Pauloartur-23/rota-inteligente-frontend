<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useSessao } from '../stores/sessao'

// Página mínima depois do login, até cada perfil ganhar a própria interface.
const sessao = useSessao()
const router = useRouter()

async function sair() {
  await sessao.sair()
  router.push('/login')
}
</script>

<template>
  <main v-if="sessao.usuario" class="pagina-simples">
    <h1>Olá, {{ sessao.usuario.nome }}</h1>
    <p>Email: {{ sessao.usuario.email }}</p>
    <p>Perfil: {{ sessao.usuario.perfil }}</p>
    <p v-if="sessao.usuario.organizacao">Organização: {{ sessao.usuario.organizacao.nome }}</p>
    <p v-if="sessao.usuario.perfil === 'admin'"><RouterLink to="/admin">Pedidos de cadastro</RouterLink></p>
    <p v-if="sessao.usuario.perfil === 'transportadora'"><RouterLink to="/transportadora">Área da transportadora</RouterLink></p>
    <p><button @click="sair">Sair</button></p>
  </main>
</template>
