<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../api'
import CadastroEquipe from './CadastroEquipe.vue'
import SeletorLocal from '../components/SeletorLocal.vue'

// Pedido de cadastro de uma entidade; o porto aprova e o login chega por email.
type Tipo = 'cliente' | 'transportadora' | 'terminal' | 'triagem' | 'motorista' | 'operador'
const TIPOS: { valor: Tipo; rotulo: string }[] = [
  { valor: 'cliente', rotulo: 'Cliente / empresa (dona da carga)' },
  { valor: 'transportadora', rotulo: 'Transportadora' },
  { valor: 'terminal', rotulo: 'Terminal' },
  { valor: 'triagem', rotulo: 'Pátio de triagem' },
  { valor: 'motorista', rotulo: 'Motorista de uma transportadora (com código de convite)' },
  { valor: 'operador', rotulo: 'Operador de uma transportadora (com código de convite)' },
]

const rota = useRoute()
const convite = typeof rota.query.convite === 'string' ? rota.query.convite : undefined
const tipo = ref<Tipo>(rota.query.perfil === 'operador' ? 'operador' : convite ? 'motorista' : 'cliente')
const comuns = reactive({ nome: '', documento: '', email: '', telefone: '' })
const dados = reactive({ tipoCliente: 'exportador', cidade: '', rntrc: '', endereco: '', capacidadeDescargaPorHora: 10, vagasPatio: 40 })
// Ponto no mapa: obrigatório (vira o ícone no mapa da operação e a base das rotas)
const local = ref<{ lat: number; lng: number } | null>(null)
const enderecoBusca = ref('')
const erro = ref('')
const enviado = ref(false)
const enviando = ref(false)

const dadosDoTipo = () =>
  ({
    cliente: { tipoCliente: dados.tipoCliente, cidade: dados.cidade },
    transportadora: { rntrc: dados.rntrc, cidade: dados.cidade },
    terminal: { endereco: dados.endereco, capacidadeDescargaPorHora: dados.capacidadeDescargaPorHora },
    triagem: { endereco: dados.endereco, vagasPatio: dados.vagasPatio },
  })[tipo.value as 'cliente']

async function enviar() {
  erro.value = ''
  if (!local.value) {
    erro.value = 'Marque a localização no mapa.'
    return
  }
  enviando.value = true
  try {
    const endereco = tipo.value === 'terminal' || tipo.value === 'triagem' ? dados.endereco : enderecoBusca.value
    await api.post('/auth/cadastro', { tipo: tipo.value, ...comuns, ...local.value, endereco: endereco.slice(0, 200), dados: dadosDoTipo() })
    enviado.value = true
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <main class="pagina-simples">
    <h1>Pedir cadastro</h1>
    <p v-if="enviado" role="status">
      Pedido enviado. Quando o porto aprovar, você recebe o login e a senha no email <strong>{{ comuns.email }}</strong>.
      <br /><RouterLink to="/login">Ir para o login</RouterLink>
    </p>
    <template v-else>
    <label class="tipo">
      Tipo de cadastro
      <select v-model="tipo">
        <option v-for="t in TIPOS" :key="t.valor" :value="t.valor">{{ t.rotulo }}</option>
      </select>
    </label>
    <CadastroEquipe v-if="tipo === 'motorista' || tipo === 'operador'" :key="tipo" :perfil="tipo" :convite="convite" />
    <form v-else @submit.prevent="enviar">
      <label>Nome / razão social <input v-model="comuns.nome" required maxlength="120" /></label>
      <label>CNPJ <input v-model="comuns.documento" required maxlength="20" inputmode="numeric" /></label>
      <label>Email <input v-model="comuns.email" type="email" required /></label>
      <label>Telefone <input v-model="comuns.telefone" type="tel" maxlength="30" /></label>

      <template v-if="tipo === 'cliente'">
        <label>
          Tipo de cliente
          <select v-model="dados.tipoCliente">
            <option value="exportador">Exportador</option>
            <option value="importador">Importador</option>
            <option value="cooperativa">Cooperativa</option>
          </select>
        </label>
        <label>Cidade <input v-model="dados.cidade" required /></label>
      </template>
      <template v-else-if="tipo === 'transportadora'">
        <label>RNTRC (registro na ANTT) <input v-model="dados.rntrc" required maxlength="20" /></label>
        <label>Cidade <input v-model="dados.cidade" required /></label>
      </template>
      <template v-else>
        <label>Endereço <input v-model="dados.endereco" required maxlength="200" /></label>
        <label v-if="tipo === 'terminal'">Capacidade de descarga (caminhões por hora) <input v-model.number="dados.capacidadeDescargaPorHora" type="number" min="1" required /></label>
        <label v-else>Vagas no pátio <input v-model.number="dados.vagasPatio" type="number" min="1" required /></label>
      </template>

      <div>
        <p>Localização no mapa *</p>
        <SeletorLocal
          :key="tipo"
          v-model="local"
          :tipo="tipo"
          @endereco="(t) => ((enderecoBusca = t), !dados.endereco && (dados.endereco = t.slice(0, 200)))"
        />
      </div>

      <p v-if="erro" role="alert" class="erro">{{ erro }}</p>
      <button :disabled="enviando">{{ enviando ? 'Enviando…' : 'Enviar pedido' }}</button>
    </form>
    </template>
  </main>
</template>

<style scoped>
.tipo {
  display: grid;
  gap: 4px;
  font-size: 14px;
}
</style>
