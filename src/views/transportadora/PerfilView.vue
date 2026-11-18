<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { api } from '../../api'
import { podeGerir, useSessao } from '../../stores/sessao'
import { useAtualizar } from './atualizar'

// Perfil da transportadora: dados aprovados pelo porto e contato editável. A frota fica em Transportes.
type Perfil = { nome: string; documento: string; email: string; telefone: string; dados: { rntrc?: string; cidade?: string }; criadoEm: string }
const { dados: p, erro, atualizar } = useAtualizar(() => api.get<Perfil | null>('/transportadora/perfil'), null)
const sessao = useSessao()
const gere = computed(() => podeGerir(sessao.usuario))

const editando = ref(false)
const contato = reactive({ email: '', telefone: '', cidade: '' })
watch(p, (v) => v && !editando.value && Object.assign(contato, { email: v.email, telefone: v.telefone, cidade: v.dados.cidade ?? '' }), { immediate: true })
const msg = ref('')
const falha = ref('')

async function acao(fn: () => Promise<unknown>, ok: string) {
  msg.value = falha.value = ''
  try {
    await fn()
    msg.value = ok
    await atualizar()
  } catch (e) {
    falha.value = (e as Error).message
  }
}
const salvarContato = () =>
  acao(async () => {
    await api.patch('/transportadora/perfil', contato)
    editando.value = false
  }, 'Contato atualizado.')
</script>

<template>
  <main class="pagina-simples larga">
    <h1>Perfil</h1>
    <p v-if="erro" role="alert" class="erro">{{ erro }}</p>
    <p v-if="msg" role="status">{{ msg }}</p>
    <p v-if="falha" role="alert" class="erro">{{ falha }}</p>

    <template v-if="p">
      <h2>Dados da empresa</h2>
      <dl class="dados">
        <div><dt>Razão social</dt><dd>{{ p.nome }}</dd></div>
        <div><dt>CNPJ</dt><dd>{{ p.documento }}</dd></div>
        <div><dt>RNTRC (ANTT)</dt><dd>{{ p.dados.rntrc ?? '—' }}</dd></div>
        <div><dt>Cliente desde</dt><dd>{{ new Date(p.criadoEm).toLocaleDateString('pt-BR') }}</dd></div>
      </dl>

      <h2>Contato</h2>
      <form v-if="editando" @submit.prevent="salvarContato">
        <label>Email de contato <input v-model="contato.email" type="email" required /></label>
        <label>Telefone <input v-model="contato.telefone" type="tel" maxlength="30" /></label>
        <label>Cidade <input v-model="contato.cidade" required maxlength="120" /></label>
        <p><button>Salvar</button><button type="button" class="secundario" @click="editando = false">Cancelar</button></p>
      </form>
      <template v-else>
        <dl class="dados">
          <div><dt>Email</dt><dd>{{ p.email }}</dd></div>
          <div><dt>Telefone</dt><dd>{{ p.telefone || '—' }}</dd></div>
          <div><dt>Cidade</dt><dd>{{ p.dados.cidade ?? '—' }}</dd></div>
        </dl>
        <p v-if="gere"><button type="button" @click="editando = true">Editar contato</button></p>
      </template>
      <p class="legenda">O login continua sendo o email com que a transportadora foi aprovada. Para trocar a senha, use Configurações no menu da sua conta.</p>

      <p class="legenda">Os caminhões e a frota cadastrada ficam em <RouterLink to="/transportadora/transportes" class="underline">Transportes</RouterLink>.</p>
    </template>
  </main>
</template>

<style scoped>
.legenda {
  color: var(--color-tinta-2);
  font-size: 14px;
}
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
.pagina-simples .secundario {
  background: var(--color-fundo-3);
  color: var(--color-tinta);
}
</style>
