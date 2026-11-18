<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { api } from '../api'

// Transportadora: cadastra operadores e motoristas; cada um recebe login e senha por email.
type Membro = { id: number; nome: string; email: string; perfil: 'operador' | 'motorista'; dados: { cnh?: string; telefone?: string } }

const equipe = ref<Membro[]>([])
const novo = reactive({ perfil: 'motorista' as Membro['perfil'], nome: '', email: '', cnh: '', telefone: '' })
const erro = ref('')
const aviso = ref('')
const enviando = ref(false)

async function carregar() {
  equipe.value = await api.get<Membro[]>('/transportadora/equipe').catch((e) => ((erro.value = e.message), []))
}

async function cadastrar() {
  erro.value = aviso.value = ''
  enviando.value = true
  try {
    const corpo = novo.perfil === 'motorista' ? { ...novo } : { perfil: novo.perfil, nome: novo.nome, email: novo.email }
    await api.post('/transportadora/equipe', corpo)
    aviso.value = `${novo.nome} cadastrado. Login e senha enviados para ${novo.email}.`
    Object.assign(novo, { nome: '', email: '', cnh: '', telefone: '' })
    await carregar()
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    enviando.value = false
  }
}

onMounted(carregar)
</script>

<template>
  <main class="pagina-simples larga">
    <h1>Minha equipe</h1>
    <form @submit.prevent="cadastrar">
      <label>
        Função
        <select v-model="novo.perfil">
          <option value="motorista">Motorista</option>
          <option value="operador">Operador</option>
        </select>
      </label>
      <label>Nome <input v-model="novo.nome" required maxlength="120" /></label>
      <label>Email <input v-model="novo.email" type="email" required /></label>
      <template v-if="novo.perfil === 'motorista'">
        <label>CNH <input v-model="novo.cnh" required maxlength="20" inputmode="numeric" /></label>
        <label>Telefone <input v-model="novo.telefone" type="tel" maxlength="30" /></label>
      </template>
      <p v-if="aviso" role="status">{{ aviso }}</p>
      <p v-if="erro" role="alert" class="erro">{{ erro }}</p>
      <button :disabled="enviando">{{ enviando ? 'Cadastrando…' : 'Cadastrar e enviar acesso' }}</button>
    </form>

    <h2>Cadastrados</h2>
    <p v-if="!equipe.length">Ninguém cadastrado ainda.</p>
    <table v-else>
      <thead>
        <tr><th>Nome</th><th>Função</th><th>Email</th><th>CNH</th></tr>
      </thead>
      <tbody>
        <tr v-for="m in equipe" :key="m.id">
          <td>{{ m.nome }}</td><td>{{ m.perfil }}</td><td>{{ m.email }}</td><td>{{ m.dados.cnh ?? '' }}</td>
        </tr>
      </tbody>
    </table>
    <p><RouterLink to="/conta">Minha conta</RouterLink></p>
  </main>
</template>
