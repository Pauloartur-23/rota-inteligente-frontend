<script setup lang="ts">
import { useRouter } from 'vue-router'
import { api } from '../../api'
import { useSessao } from '../../stores/sessao'
import { useAtualizar } from './atualizar'

// Dados da transportadora que o porto aprovou (só leitura por enquanto).
type Perfil = { nome: string; documento: string; email: string; telefone: string; dados: { rntrc?: string; cidade?: string }; criadoEm: string }
const { dados: p, erro } = useAtualizar(() => api.get<Perfil | null>('/transportadora/perfil'), null)
const sessao = useSessao()
const router = useRouter()

async function sair() {
  await sessao.sair()
  router.push('/login')
}
</script>

<template>
  <main class="pagina-simples">
    <h1>Perfil</h1>
    <p v-if="erro" role="alert" class="erro">{{ erro }}</p>
    <dl v-if="p" class="dados">
      <div><dt>Razão social</dt><dd>{{ p.nome }}</dd></div>
      <div><dt>CNPJ</dt><dd>{{ p.documento }}</dd></div>
      <div><dt>RNTRC (ANTT)</dt><dd>{{ p.dados.rntrc ?? '—' }}</dd></div>
      <div><dt>Cidade</dt><dd>{{ p.dados.cidade ?? '—' }}</dd></div>
      <div><dt>Email</dt><dd>{{ p.email }}</dd></div>
      <div><dt>Telefone</dt><dd>{{ p.telefone || '—' }}</dd></div>
      <div><dt>Cliente desde</dt><dd>{{ new Date(p.criadoEm).toLocaleDateString('pt-BR') }}</dd></div>
    </dl>
    <p><button @click="sair">Sair</button></p>
  </main>
</template>

<style scoped>
.dados {
  display: grid;
  gap: 8px;
}
.dados div {
  display: grid;
  grid-template-columns: 130px 1fr;
  gap: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--color-borda);
}
.dados dt {
  color: var(--color-tinta-2);
}
.dados dd {
  margin: 0;
  word-break: break-word;
}
</style>
