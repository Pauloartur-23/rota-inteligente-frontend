<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { api, type Membro } from '../../api'
import { useAtualizar } from './atualizar'

// Motoristas ou operadores da transportadora: listar, ver, adicionar (acesso por email) e apagar.
const props = defineProps<{ perfil: Membro['perfil'] }>()
const nomes = { motorista: ['Motoristas', 'motorista'], operador: ['Operadores', 'operador'] } as const
const titulo = computed(() => nomes[props.perfil][0])
const singular = computed(() => nomes[props.perfil][1])

const { dados: equipe, erro: erroLista, atualizar } = useAtualizar(() => api.get<Membro[]>('/transportadora/equipe'), [] as Membro[])
const lista = computed(() => equipe.value.filter((m) => m.perfil === props.perfil))

const novo = reactive({ nome: '', email: '', cnh: '', telefone: '' })
const aberto = ref<number | null>(null)
const erro = ref('')
const aviso = ref('')
const ocupado = ref(false)

async function adicionar() {
  erro.value = aviso.value = ''
  ocupado.value = true
  try {
    const corpo = props.perfil === 'motorista' ? { perfil: 'motorista', ...novo } : { perfil: 'operador', nome: novo.nome, email: novo.email }
    await api.post('/transportadora/equipe', corpo)
    aviso.value = `${novo.nome} cadastrado. Login e senha enviados para ${novo.email}.`
    Object.assign(novo, { nome: '', email: '', cnh: '', telefone: '' })
    await atualizar()
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    ocupado.value = false
  }
}

async function apagar(m: Membro) {
  if (!confirm(`Apagar ${m.nome}? O acesso dele deixa de funcionar e isso não pode ser desfeito.`)) return
  erro.value = aviso.value = ''
  try {
    await api.del(`/transportadora/equipe/${m.id}`)
    aviso.value = `${m.nome} foi apagado.`
    await atualizar()
  } catch (e) {
    erro.value = (e as Error).message
  }
}
</script>

<template>
  <main class="pagina-simples larga">
    <h1>{{ titulo }}</h1>
    <p v-if="aviso" role="status">{{ aviso }}</p>
    <p v-if="erro || erroLista" role="alert" class="erro">{{ erro || erroLista }}</p>

    <h2>Cadastrados ({{ lista.length }})</h2>
    <p v-if="!lista.length">Nenhum {{ singular }} cadastrado ainda.</p>
    <ul v-else class="lista">
      <li v-for="m in lista" :key="m.id">
        <div class="linha">
          <button type="button" class="link" :aria-expanded="aberto === m.id" @click="aberto = aberto === m.id ? null : m.id">{{ m.nome }}</button>
          <span class="email">{{ m.email }}</span>
          <button type="button" class="apagar" :aria-label="`Apagar ${m.nome}`" @click="apagar(m)">Apagar</button>
        </div>
        <dl v-if="aberto === m.id" class="detalhes">
          <div><dt>Email</dt><dd>{{ m.email }}</dd></div>
          <div v-if="m.dados.cnh"><dt>CNH</dt><dd>{{ m.dados.cnh }}</dd></div>
          <div v-if="m.perfil === 'motorista'"><dt>Telefone</dt><dd>{{ m.dados.telefone || '—' }}</dd></div>
          <div><dt>Cadastrado em</dt><dd>{{ new Date(m.criadoEm).toLocaleString('pt-BR') }}</dd></div>
        </dl>
      </li>
    </ul>

    <h2>Adicionar {{ singular }}</h2>
    <form @submit.prevent="adicionar">
      <label>Nome <input v-model="novo.nome" required maxlength="120" /></label>
      <label>Email <input v-model="novo.email" type="email" required /></label>
      <template v-if="perfil === 'motorista'">
        <label>CNH <input v-model="novo.cnh" required maxlength="20" inputmode="numeric" /></label>
        <label>Telefone <input v-model="novo.telefone" type="tel" maxlength="30" /></label>
      </template>
      <button :disabled="ocupado">{{ ocupado ? 'Cadastrando…' : 'Cadastrar e enviar acesso' }}</button>
    </form>
  </main>
</template>

<style scoped>
.lista {
  display: grid;
  gap: 8px;
  padding: 0;
  list-style: none;
}
.lista li {
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--color-fundo-2);
}
.linha {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
}
.email {
  color: var(--color-tinta-2);
  font-size: 14px;
  word-break: break-all;
}
.pagina-simples .link {
  height: auto;
  padding: 0;
  background: none;
  color: var(--color-tinta);
  font-weight: 700;
  text-decoration: underline;
}
.pagina-simples .apagar {
  margin-left: auto;
  height: 32px;
  background: var(--color-perigo-fundo);
  color: var(--color-perigo);
}
.detalhes {
  display: grid;
  gap: 4px;
  margin-top: 8px;
  font-size: 14px;
}
.detalhes div {
  display: flex;
  gap: 8px;
}
.detalhes dt {
  min-width: 110px;
  color: var(--color-tinta-2);
}
</style>
