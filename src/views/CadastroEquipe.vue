<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { api } from '../api'

// Motorista ou operador pede entrada na equipe de uma transportadora com o código de convite.
// A transportadora aprova e o login e a senha chegam por email.
const props = defineProps<{ perfil: 'motorista' | 'operador'; convite?: string }>()
const f = reactive({
  codigo: props.convite ?? '',
  nome: '',
  email: '',
  cpf: '',
  telefone: '',
  nascimento: '',
  cidade: '',
  cnh: '',
  cnhCategoria: 'E',
  cnhValidade: '',
  toxicologicoValidade: '',
  ear: true,
  mopp: false,
  moppValidade: '',
  funcao: 'Planejador de carga',
  turno: 'Integral',
})
const transportadora = ref('')
const erro = ref('')
const enviado = ref('')
const enviando = ref(false)

async function conferir() {
  transportadora.value = ''
  if (f.codigo.trim().length < 4) return
  transportadora.value = await api
    .get<{ transportadora: string }>(`/auth/convite/${encodeURIComponent(f.codigo.trim())}`)
    .then((r) => r.transportadora)
    .catch(() => '')
}
watch(() => props.convite, (c) => c && ((f.codigo = c), conferir()), { immediate: true })

async function enviar() {
  erro.value = ''
  enviando.value = true
  const { funcao, turno, ...mot } = f
  const corpo =
    props.perfil === 'motorista'
      ? { ...mot, perfil: 'motorista' }
      : { perfil: 'operador', codigo: f.codigo, nome: f.nome, email: f.email, cpf: f.cpf, telefone: f.telefone, funcao, turno }
  try {
    enviado.value = (await api.post<{ transportadora: string }>('/auth/cadastro-equipe', corpo)).transportadora
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <p v-if="enviado" role="status">
    Pedido enviado para <strong>{{ enviado }}</strong>. Quando aprovarem, você recebe o login e a senha no email <strong>{{ f.email }}</strong>.
    <br /><RouterLink to="/login">Ir para o login</RouterLink>
  </p>
  <form v-else @submit.prevent="enviar">
    <label>
      Código de convite da transportadora
      <input v-model="f.codigo" required maxlength="12" autocapitalize="characters" placeholder="Ex.: 888C4A" @blur="conferir" />
    </label>
    <p v-if="transportadora" role="status">Transportadora: <strong>{{ transportadora }}</strong></p>
    <label>Nome completo <input v-model="f.nome" required maxlength="120" /></label>
    <label>Email <input v-model="f.email" type="email" required /></label>
    <label>CPF <input v-model="f.cpf" required inputmode="numeric" maxlength="14" placeholder="000.000.000-00" /></label>
    <label>Telefone <input v-model="f.telefone" type="tel" maxlength="30" /></label>
    <template v-if="perfil === 'motorista'">
      <label>Nascimento <input v-model="f.nascimento" type="date" /></label>
      <label>Cidade <input v-model="f.cidade" maxlength="120" /></label>
      <label>Número da CNH <input v-model="f.cnh" required maxlength="20" inputmode="numeric" /></label>
      <label>
        Categoria da CNH
        <select v-model="f.cnhCategoria"><option>C</option><option>D</option><option>E</option></select>
      </label>
      <label>Validade da CNH <input v-model="f.cnhValidade" type="date" /></label>
      <label>Exame toxicológico válido até <input v-model="f.toxicologicoValidade" type="date" /></label>
      <label class="checar"><input v-model="f.ear" type="checkbox" /> Minha CNH tem EAR</label>
      <label class="checar"><input v-model="f.mopp" type="checkbox" /> Tenho MOPP (cargas perigosas)</label>
      <label v-if="f.mopp">Validade do MOPP <input v-model="f.moppValidade" type="date" /></label>
    </template>
    <template v-else>
      <label>
        Função
        <select v-model="f.funcao"><option>Planejador de carga</option><option>Despachante</option><option>Supervisor</option></select>
      </label>
      <label>
        Turno
        <select v-model="f.turno"><option>Manhã</option><option>Tarde</option><option>Noite</option><option>Integral</option></select>
      </label>
    </template>
    <p v-if="erro" role="alert" class="erro">{{ erro }}</p>
    <div><button :disabled="enviando">{{ enviando ? 'Enviando…' : 'Pedir entrada na equipe' }}</button></div>
  </form>
</template>

<style scoped>
.checar {
  display: flex !important;
  align-items: center;
  gap: 8px;
}
.checar input {
  width: 18px;
  height: 18px;
  accent-color: #000;
}
</style>
