<script setup lang="ts">
// Pedido de cadastro de uma entidade, em etapas: tipo, dados, localização e revisão.
// O porto aprova e o login chega por email. Fica dentro da tela de acesso (LoginView).
import { computed, reactive, ref } from 'vue'
import { api } from '../api'
import SeletorLocal from '../components/SeletorLocal.vue'

type Tipo = 'cliente' | 'transportadora' | 'terminal' | 'triagem'
const TIPOS: { valor: Tipo; rotulo: string; texto: string; icone: string }[] = [
  { valor: 'cliente', rotulo: 'Cliente / empresa', texto: 'Dona da carga: exporta, importa ou é cooperativa.', icone: 'M4 21V7l8-4 8 4v14M9 21v-6h6v6M8 10h.01M12 10h.01M16 10h.01' },
  { valor: 'transportadora', rotulo: 'Transportadora', texto: 'Leva a carga até o porto com a própria frota.', icone: 'M3 17h2l2-8h10l2 8h2M7 17a2 2 0 1 0 4 0M13 17a2 2 0 1 0 4 0' },
  { valor: 'terminal', rotulo: 'Terminal', texto: 'Recebe e descarrega os caminhões no porto.', icone: 'M3 21h18M5 21V10l7-5 7 5v11M9 21v-5h6v5' },
  { valor: 'triagem', rotulo: 'Pátio de triagem', texto: 'Onde os caminhões esperam a chamada do terminal.', icone: 'M4 4h16v16H4zM4 12h16M12 4v16' },
]
const ETAPAS = ['Tipo', 'Dados', 'Local', 'Revisão']

const etapa = ref(0)
const tipo = ref<Tipo>('cliente')
const comuns = reactive({ nome: '', documento: '', email: '', telefone: '' })
const dados = reactive({ tipoCliente: 'exportador', cidade: '', rntrc: '', endereco: '', capacidadeDescargaPorHora: 10, vagasPatio: 40 })
// Ponto no mapa: obrigatório (vira o ícone no mapa da operação e a base das rotas)
const local = ref<{ lat: number; lng: number } | null>(null)
const enderecoBusca = ref('')
const erro = ref('')
const enviado = ref(false)
const enviando = ref(false)

const tipoAtual = computed(() => TIPOS.find((t) => t.valor === tipo.value)!)
const ehLocal = computed(() => tipo.value === 'terminal' || tipo.value === 'triagem')

// CNPJ com máscara 00.000.000/0000-00
const digitos = (s: string) => s.replace(/\D/g, '')
function mascararCnpj() {
  const d = digitos(comuns.documento).slice(0, 14)
  comuns.documento = d.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2')
}

const dadosDoTipo = () =>
  ({
    cliente: { tipoCliente: dados.tipoCliente, cidade: dados.cidade },
    transportadora: { rntrc: dados.rntrc, cidade: dados.cidade },
    terminal: { endereco: dados.endereco, capacidadeDescargaPorHora: dados.capacidadeDescargaPorHora },
    triagem: { endereco: dados.endereco, vagasPatio: dados.vagasPatio },
  })[tipo.value as 'cliente']

const resumo = computed(() => {
  const linhas: [string, string][] = [
    ['Tipo', tipoAtual.value.rotulo],
    ['Nome', comuns.nome],
    ['CNPJ', comuns.documento],
    ['Email', comuns.email],
    ['Telefone', comuns.telefone || '—'],
  ]
  if (tipo.value === 'cliente') linhas.push(['Tipo de cliente', dados.tipoCliente], ['Cidade', dados.cidade])
  if (tipo.value === 'transportadora') linhas.push(['RNTRC', dados.rntrc], ['Cidade', dados.cidade])
  if (ehLocal.value) linhas.push(['Endereço', dados.endereco])
  if (tipo.value === 'terminal') linhas.push(['Descarga', `${dados.capacidadeDescargaPorHora} caminhões por hora`])
  if (tipo.value === 'triagem') linhas.push(['Vagas no pátio', String(dados.vagasPatio)])
  linhas.push(['Localização', local.value ? `${local.value.lat.toFixed(5)}, ${local.value.lng.toFixed(5)}` : '—'])
  return linhas
})

function avancar() {
  erro.value = ''
  if (etapa.value === 1 && digitos(comuns.documento).length !== 14) {
    erro.value = 'O CNPJ precisa ter 14 números.'
    return
  }
  if (etapa.value === 2 && !local.value) {
    erro.value = 'Marque a localização no mapa.'
    return
  }
  etapa.value++
}

async function enviar() {
  erro.value = ''
  enviando.value = true
  try {
    const endereco = ehLocal.value ? dados.endereco : enderecoBusca.value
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
  <div class="cadastro">
    <div v-if="enviado" class="enviado" role="status">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>
      <h1 id="t-cadastro">Pedido enviado</h1>
      <p>Quando o porto aprovar, o login e a senha chegam no email <strong>{{ comuns.email }}</strong>.</p>
      <RouterLink to="/login" class="tp-botao">Ir para o login</RouterLink>
    </div>

    <template v-else>
      <header>
        <h1 id="t-cadastro">Pedir cadastro</h1>
        <RouterLink to="/login" class="tp-botao-linha peq voltar">← Já tem cadastro? Faça login</RouterLink>
        <ol class="passos" aria-label="Etapas do cadastro">
          <li v-for="(e, i) in ETAPAS" :key="e" :class="{ feito: i < etapa, atual: i === etapa }" :aria-current="i === etapa ? 'step' : undefined">
            <span class="num">{{ i + 1 }}</span>{{ e }}
          </li>
        </ol>
      </header>

      <form class="corpo" @submit.prevent="etapa < 3 ? avancar() : enviar()">
        <!-- 1. Tipo -->
        <fieldset v-if="etapa === 0" class="tipos">
          <legend>Que tipo de empresa você cadastra?</legend>
          <label v-for="t in TIPOS" :key="t.valor" class="tipo" :class="{ marcado: tipo === t.valor }">
            <input v-model="tipo" type="radio" name="tipo" :value="t.valor" class="sr-only" />
            <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="t.icone" /></svg>
            <span><strong>{{ t.rotulo }}</strong><small>{{ t.texto }}</small></span>
          </label>
        </fieldset>

        <!-- 2. Dados -->
        <div v-else-if="etapa === 1" class="grade">
          <p class="nota">Dados de {{ tipoAtual.rotulo.toLowerCase() }}. O email é para onde vai o login.</p>
          <label class="tp-campo largo">Nome / razão social <input v-model="comuns.nome" required maxlength="120" autocomplete="organization" /></label>
          <label class="tp-campo">CNPJ <input v-model="comuns.documento" required inputmode="numeric" placeholder="00.000.000/0000-00" @input="mascararCnpj" /></label>
          <label class="tp-campo">Telefone <input v-model="comuns.telefone" type="tel" maxlength="30" autocomplete="tel" placeholder="(47) 99999-9999" /></label>
          <label class="tp-campo largo">Email <input v-model="comuns.email" type="email" required autocomplete="email" /></label>

          <template v-if="tipo === 'cliente'">
            <label class="tp-campo">
              Tipo de cliente
              <select v-model="dados.tipoCliente">
                <option value="exportador">Exportador</option>
                <option value="importador">Importador</option>
                <option value="cooperativa">Cooperativa</option>
              </select>
            </label>
            <label class="tp-campo">Cidade <input v-model="dados.cidade" required maxlength="80" /></label>
          </template>
          <template v-else-if="tipo === 'transportadora'">
            <label class="tp-campo">RNTRC (registro na ANTT) <input v-model="dados.rntrc" required maxlength="20" inputmode="numeric" /></label>
            <label class="tp-campo">Cidade <input v-model="dados.cidade" required maxlength="80" /></label>
          </template>
          <template v-else>
            <label class="tp-campo largo">Endereço <input v-model="dados.endereco" required maxlength="200" /></label>
            <label v-if="tipo === 'terminal'" class="tp-campo">Descarga (caminhões por hora) <input v-model.number="dados.capacidadeDescargaPorHora" type="number" min="1" required /></label>
            <label v-else class="tp-campo">Vagas no pátio <input v-model.number="dados.vagasPatio" type="number" min="1" required /></label>
          </template>
        </div>

        <!-- 3. Local -->
        <div v-else-if="etapa === 2" class="local">
          <p class="nota">Busque o endereço ou clique no mapa. O ponto vira o ícone no mapa da operação e a base das rotas.</p>
          <SeletorLocal
            :key="tipo"
            v-model="local"
            :tipo="tipo"
            :endereco-inicial="dados.endereco || dados.cidade"
            @endereco="(t) => ((enderecoBusca = t), !dados.endereco && (dados.endereco = t.slice(0, 200)))"
          />
        </div>

        <!-- 4. Revisão -->
        <div v-else class="revisao">
          <p class="nota">Confira antes de enviar. Depois de aprovado, só o porto muda estes dados.</p>
          <dl class="tp-dados">
            <div v-for="[k, v] in resumo" :key="k"><dt>{{ k }}</dt><dd>{{ v }}</dd></div>
          </dl>
        </div>

        <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
        <div class="acoes">
          <button v-if="etapa > 0" type="button" class="tp-botao-linha" @click="(etapa--, (erro = ''))">Voltar</button>
          <button class="tp-botao" :disabled="enviando">{{ etapa < 3 ? 'Continuar' : enviando ? 'Enviando…' : 'Enviar pedido' }}</button>
        </div>
      </form>
      <p class="rodape">Já tem cadastro? <RouterLink to="/login" class="tp-link">Faça login</RouterLink></p>
    </template>
  </div>
</template>

<style scoped>
.cadastro {
  display: grid;
  gap: 24px;
  width: min(100%, 560px);
  margin: 0 auto;
}
h1 {
  margin: 0;
  font-size: 32px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.voltar {
  margin-top: 12px;
}
.rodape {
  margin: 0;
  color: var(--color-tinta-2);
  font-size: 14px;
  text-align: center;
}
.passos {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin: 20px 0 0;
  padding: 0;
  list-style: none;
}
.passos li {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 10px;
  border-top: 3px solid var(--color-fundo-3);
  color: var(--color-tinta-3);
  font-size: 13px;
  font-weight: 500;
}
.passos li.atual,
.passos li.feito {
  border-color: var(--color-tinta);
  color: var(--color-tinta);
}
.num {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--color-fundo-3);
  font-size: 12px;
}
.atual .num,
.feito .num {
  background: var(--color-tinta);
  color: #fff;
}
.corpo {
  display: grid;
  gap: 18px;
}
.nota {
  margin: 0;
  color: var(--color-tinta-2);
  font-size: 14px;
}
.tipos {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  border: 0;
}
.tipos legend {
  margin-bottom: 12px;
  font-size: 16px;
  font-weight: 600;
}
.tipo {
  display: flex;
  gap: 12px;
  padding: 16px;
  border: 1.5px solid var(--color-borda);
  border-radius: 16px;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}
.tipo:hover {
  border-color: var(--color-tinta-3);
}
.tipo.marcado {
  border-color: var(--color-tinta);
  background: var(--color-fundo-2);
}
.tipo:has(input:focus-visible) {
  outline: 2px solid var(--color-tinta);
  outline-offset: 2px;
}
.tipo svg {
  flex: none;
  width: 26px;
  height: 26px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.tipo span {
  display: grid;
  gap: 4px;
}
.tipo small {
  color: var(--color-tinta-2);
  font-size: 13px;
  line-height: 1.35;
}
.grade {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
  gap: 14px;
}
.grade .nota,
.largo {
  grid-column: 1 / -1;
}
.local {
  display: grid;
  gap: 12px;
}
.acoes {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
.enviado {
  display: grid;
  justify-items: start;
  gap: 12px;
  padding-top: 10vh;
}
.enviado svg {
  width: 48px;
  height: 48px;
  padding: 10px;
  border-radius: 50%;
  background: var(--color-tinta);
  fill: none;
  stroke: #fff;
  stroke-width: 2.4;
}
.enviado p {
  margin: 0 0 8px;
  color: var(--color-tinta-2);
}
@media (max-width: 480px) {
  .passos li {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    font-size: 12px;
  }
}
</style>
