<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { api } from '../api'

// Porto: aprova ou recusa os pedidos de cadastro. Ao aprovar, o login e a senha vão por email.
type Pedido = { id: number; tipo: string; nome: string; documento: string; email: string; telefone: string; dados: Record<string, unknown>; status: string; motivo: string | null; criadoEm: string }

const status = ref<'pendente' | 'aprovado' | 'recusado'>('pendente')
const pedidos = ref<Pedido[]>([])
const erro = ref('')
const aviso = ref('')
const ocupado = ref<number | null>(null)

async function carregar() {
  erro.value = ''
  try {
    pedidos.value = await api.get<Pedido[]>(`/admin/cadastros?status=${status.value}`)
  } catch (e) {
    erro.value = (e as Error).message
  }
}

async function decidir(p: Pedido, acao: 'aprovar' | 'recusar') {
  const motivo = acao === 'recusar' ? prompt(`Motivo da recusa de ${p.nome} (opcional):`) : undefined
  if (motivo === null) return
  ocupado.value = p.id
  erro.value = aviso.value = ''
  try {
    await api.post(`/admin/cadastros/${p.id}/${acao}`, acao === 'recusar' ? { motivo: motivo || undefined } : {})
    aviso.value = acao === 'aprovar' ? `${p.nome} aprovado. Login e senha enviados para ${p.email}.` : `${p.nome} recusado.`
    await carregar()
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    ocupado.value = null
  }
}

onMounted(carregar)
watch(status, carregar)
</script>

<template>
  <main class="pagina-simples larga">
    <h1>Pedidos de cadastro</h1>
    <label>
      Mostrar
      <select v-model="status">
        <option value="pendente">Pendentes</option>
        <option value="aprovado">Aprovados</option>
        <option value="recusado">Recusados</option>
      </select>
    </label>
    <p v-if="aviso" role="status">{{ aviso }}</p>
    <p v-if="erro" role="alert" class="erro">{{ erro }}</p>
    <p v-if="!pedidos.length">Nenhum pedido {{ status }}.</p>
    <table v-else>
      <thead>
        <tr><th>Tipo</th><th>Nome</th><th>CNPJ</th><th>Email</th><th>Dados</th><th v-if="status === 'pendente'">Ações</th></tr>
      </thead>
      <tbody>
        <tr v-for="p in pedidos" :key="p.id">
          <td>{{ p.tipo }}</td>
          <td>{{ p.nome }}</td>
          <td>{{ p.documento }}</td>
          <td>{{ p.email }}</td>
          <td>
            <span v-for="(v, k) in p.dados" :key="k">{{ k }}: {{ v }}<br /></span>
            <span v-if="p.motivo">motivo: {{ p.motivo }}</span>
          </td>
          <td v-if="status === 'pendente'">
            <button :disabled="ocupado === p.id" @click="decidir(p, 'aprovar')">Aprovar</button>
            <button :disabled="ocupado === p.id" @click="decidir(p, 'recusar')">Recusar</button>
          </td>
        </tr>
      </tbody>
    </table>
    <p><RouterLink to="/conta">Minha conta</RouterLink></p>
  </main>
</template>
