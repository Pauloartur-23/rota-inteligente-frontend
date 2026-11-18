<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { api } from '../../api'
import { podeGerir, useSessao } from '../../stores/sessao'
import Janela from './Janela.vue'
import PaginaTransp from './PaginaTransp.vue'
import { useAtualizar } from './atualizar'

// Perfil da transportadora: dados aprovados pelo porto e contato editável. A frota fica em Transportes.
type Perfil = { nome: string; documento: string; email: string; telefone: string; dados: { rntrc?: string; cidade?: string }; criadoEm: string }
const { dados: p, erro, atualizar } = useAtualizar(() => api.get<Perfil | null>('/transportadora/perfil'), null)
const sessao = useSessao()
const gere = computed(() => podeGerir(sessao.usuario))

const editando = ref(false)
const contato = reactive({ email: '', telefone: '', cidade: '' })
watch([p, editando], ([v]) => v && !editando.value && Object.assign(contato, { email: v.email, telefone: v.telefone, cidade: v.dados.cidade ?? '' }), { immediate: true })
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
  <PaginaTransp titulo="Perfil" sub="Dados da transportadora aprovados pelo porto">
    <p v-if="msg" role="status" class="tp-aviso">{{ msg }}</p>
    <p v-if="erro || falha" role="alert" class="tp-erro">{{ erro || falha }}</p>

    <div v-if="p" class="tp-grade g2">
      <section class="tp-cartao" aria-labelledby="t-empresa">
        <h2 id="t-empresa">Empresa</h2>
        <dl class="tp-dados">
          <div><dt>Razão social</dt><dd>{{ p.nome }}</dd></div>
          <div><dt>CNPJ</dt><dd class="tp-num">{{ p.documento }}</dd></div>
          <div><dt>RNTRC (ANTT)</dt><dd>{{ p.dados.rntrc ?? '—' }}</dd></div>
          <div><dt>Cliente desde</dt><dd class="tp-num">{{ new Date(p.criadoEm).toLocaleDateString('pt-BR') }}</dd></div>
        </dl>
        <p class="tp-nota">Caminhões e frota ficam em <RouterLink to="/transportadora/transportes" class="tp-link">Transportes</RouterLink>.</p>
      </section>

      <section class="tp-cartao" aria-labelledby="t-contato">
        <div class="cabeca">
          <h2 id="t-contato">Contato</h2>
          <button v-if="gere" type="button" class="tp-botao peq" @click="editando = true">Editar contato</button>
        </div>
        <dl class="tp-dados">
          <div><dt>Email</dt><dd>{{ p.email }}</dd></div>
          <div><dt>Telefone</dt><dd>{{ p.telefone || '—' }}</dd></div>
          <div><dt>Cidade</dt><dd>{{ p.dados.cidade ?? '—' }}</dd></div>
        </dl>
        <p class="tp-nota">O login continua sendo o email com que a transportadora foi aprovada. Para trocar a senha, use Configurações no menu da conta.</p>
      </section>
    </div>

    <Janela v-model="editando" titulo="Editar contato">
      <form class="tp-form coluna" @submit.prevent="salvarContato">
        <label class="tp-campo">Email de contato <input v-model="contato.email" type="email" required /></label>
        <label class="tp-campo">Telefone <input v-model="contato.telefone" type="tel" maxlength="30" /></label>
        <label class="tp-campo">Cidade <input v-model="contato.cidade" required maxlength="120" /></label>
        <p v-if="falha" role="alert" class="tp-erro">{{ falha }}</p>
        <div><button class="tp-botao">Salvar</button></div>
      </form>
    </Janela>
  </PaginaTransp>
</template>

<style scoped>
.cabeca {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
</style>
