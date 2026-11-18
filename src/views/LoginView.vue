<script setup lang="ts">
// Login e cadastro na mesma tela: metade é um painel preto com uma frase, a outra metade é o formulário.
// Ao trocar, o painel cresce até cobrir a tela e desliza para o outro lado, revelando o outro formulário.
import gsap from 'gsap'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { inicioDo, useSessao } from '../stores/sessao'
import CadastroView from './CadastroView.vue'

const sessao = useSessao()
const rota = useRoute()
const router = useRouter()

type Modo = 'login' | 'cadastro' | 'esqueci'
const modoDaRota = (): Modo => (rota.name === 'cadastro' ? 'cadastro' : rota.name === 'esqueci' ? 'esqueci' : 'login')
const modo = ref<Modo>(modoDaRota()) // formulário à mostra: troca quando o painel cobre a tela
const FRASES = {
  login: { titulo: 'Cada caminhão na hora certa.', texto: 'Sem fila na BR-280: o horário de saída é calculado para chegar ao porto na janela do terminal.' },
  esqueci: { titulo: 'Acontece com todo mundo.', texto: 'Digite o email da sua conta e mandamos uma senha nova para ele em instantes.' },
  cadastro: { titulo: 'Entre para a operação do porto.', texto: 'Peça o cadastro da sua empresa. O porto confere os dados e o login chega no seu email.' },
}
const frase = computed(() => FRASES[modo.value])

// ---------- Painel animado ----------
const painel = ref<HTMLElement>()
const largo = window.matchMedia('(min-width: 768px)')
const semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)')
const lugar = (m: Modo) => ({ left: m === 'login' ? '0%' : '50%', width: '50%' })
let tl: gsap.core.Timeline | null = null

function posicionar() {
  if (!painel.value) return
  tl?.kill()
  if (largo.matches) gsap.set(painel.value, lugar(modo.value))
  else gsap.set(painel.value, { clearProps: 'left,width' }) // celular: o painel vira uma faixa em cima (CSS)
}
onMounted(() => {
  posicionar()
  largo.addEventListener('change', posicionar)
})
onBeforeUnmount(() => {
  tl?.kill()
  largo.removeEventListener('change', posicionar)
})

watch(
  () => rota.name,
  () => {
    const alvo = modoDaRota()
    if (alvo === modo.value && !tl?.isActive()) return
    if (!painel.value || !largo.matches || semMovimento.matches) {
      modo.value = alvo
      return posicionar()
    }
    tl?.kill()
    tl = gsap
      .timeline()
      .to(painel.value, { left: '0%', width: '100%', duration: 0.45, ease: 'power3.in' }) // cresce e cobre a tela
      .call(() => {
        modo.value = alvo
      })
      .to(painel.value, { ...lugar(alvo), duration: 0.55, ease: 'power3.out' }) // vai para o outro lado
  },
)

// ---------- Esqueci a senha (mesmo lado do login: o painel não se move) ----------
const esqueci = computed(() => modo.value === 'esqueci')
const pedido = ref<'' | 'enviando' | 'enviado'>('')
async function pedirSenha() {
  erro.value = ''
  pedido.value = 'enviando'
  try {
    await api.post('/auth/esqueci', { email: email.value })
    pedido.value = 'enviado'
  } catch (e) {
    erro.value = (e as Error).message
    pedido.value = ''
  }
}
watch(esqueci, () => ((pedido.value = ''), (erro.value = '')))

// ---------- Login ----------
const email = ref('')
const senha = ref('')
const verSenha = ref(false)
const erro = ref('')
const enviando = ref(false)
async function entrar() {
  erro.value = ''
  enviando.value = true
  try {
    const u = await sessao.entrar(email.value, senha.value)
    const volta = typeof rota.query.volta === 'string' && rota.query.volta.startsWith('/') ? rota.query.volta : null
    router.push(volta ?? inicioDo(u.perfil))
  } catch (e) {
    erro.value = (e as Error).message
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <main class="acesso">
    <aside ref="painel" class="painel" aria-live="polite">
      <div class="painel-conteudo">
        <svg class="marca" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17h2l2-8h10l2 8h2M7 17a2 2 0 1 0 4 0M13 17a2 2 0 1 0 4 0M9 5h6" /></svg>
        <h2>{{ frase.titulo }}</h2>
        <p>{{ frase.texto }}</p>
      </div>
    </aside>

    <section v-show="esqueci" class="lado esquerdo centro" aria-labelledby="t-esqueci">
      <div v-if="pedido === 'enviado'" class="caixa" role="status">
        <h1 id="t-esqueci">Confira seu email</h1>
        <p class="sub">Se <strong>{{ email }}</strong> tiver acesso, uma senha nova chega em instantes. A senha antiga deixa de valer.</p>
        <RouterLink to="/login" class="tp-botao cheio">Voltar ao login</RouterLink>
      </div>
      <form v-else class="caixa" @submit.prevent="pedirSenha">
        <h1 id="t-esqueci">Esqueci minha senha</h1>
        <p class="sub">Digite o email da sua conta. Mandamos uma senha nova para ele; depois você pode trocá-la em Configurações.</p>
        <label class="tp-campo">Email <input v-model="email" type="email" autocomplete="username" required /></label>
        <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
        <button class="tp-botao cheio" :disabled="pedido === 'enviando'">{{ pedido === 'enviando' ? 'Enviando…' : 'Mandar senha nova' }}</button>
        <p class="troca"><RouterLink to="/login" class="tp-link">← Voltar ao login</RouterLink></p>
      </form>
    </section>

    <section v-show="modo === 'login'" class="lado direito" aria-labelledby="t-login">
      <form class="caixa" @submit.prevent="entrar">
        <h1 id="t-login">Entrar</h1>
        <p class="sub">Use o email e a senha que chegaram quando o seu acesso foi aprovado.</p>
        <label class="tp-campo">Email <input v-model="email" type="email" autocomplete="username" required /></label>
        <label class="tp-campo">
          Senha
          <span class="senha">
            <input v-model="senha" :type="verSenha ? 'text' : 'password'" autocomplete="current-password" required />
            <button type="button" class="ver" :aria-pressed="verSenha" @click="verSenha = !verSenha">{{ verSenha ? 'Ocultar' : 'Mostrar' }}</button>
          </span>
        </label>
        <RouterLink to="/esqueci-senha" class="tp-link esqueceu">Esqueci minha senha</RouterLink>
        <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
        <button class="tp-botao cheio" :disabled="enviando">{{ enviando ? 'Entrando…' : 'Entrar' }}</button>
        <p class="troca">Ainda não tem acesso? <RouterLink to="/cadastro" class="tp-link">Pedir cadastro</RouterLink></p>
      </form>
    </section>

    <section v-show="modo === 'cadastro'" class="lado esquerdo" aria-labelledby="t-cadastro">
      <CadastroView />
    </section>
  </main>
</template>

<style src="./transportadora/padrao.css"></style>
<style scoped>
.acesso {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  overflow: hidden;
  background: var(--color-fundo);
}
.painel {
  position: absolute;
  z-index: 2;
  top: 0;
  bottom: 0;
  left: 0;
  width: 50%;
  display: grid;
  place-items: center;
  padding: 48px;
  overflow: hidden;
  background: radial-gradient(120% 90% at 20% 0%, #2a2a2a 0%, #000 60%);
  color: #fff;
}
.painel-conteudo {
  width: min(100%, 420px);
}
.marca {
  width: 44px;
  height: 44px;
  margin-bottom: 28px;
  fill: none;
  stroke: #fff;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.painel h2 {
  margin: 0 0 14px;
  font-size: clamp(28px, 3.4vw, 44px);
  font-weight: 700;
  line-height: 1.08;
  letter-spacing: -0.02em;
}
.painel p {
  margin: 0;
  color: #bdbdbd;
  font-size: 16px;
  line-height: 1.5;
}
.lado {
  min-height: 0;
  overflow-y: auto;
  padding: 40px 24px;
}
.direito {
  grid-column: 2;
  display: grid;
  place-items: center;
}
.esquerdo {
  grid-column: 1;
}
.centro {
  display: grid;
  place-items: center;
}
.caixa {
  display: grid;
  gap: 16px;
  width: min(100%, 380px);
}
h1 {
  margin: 0;
  font-size: 32px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.sub {
  margin: -6px 0 6px;
  color: var(--color-tinta-2);
  font-size: 14px;
}
.senha {
  position: relative;
  display: block;
}
.senha input {
  width: 100%;
  padding-right: 84px;
}
.ver {
  position: absolute;
  top: 50%;
  right: 8px;
  transform: translateY(-50%);
  padding: 4px 8px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--color-tinta-2);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.ver:focus-visible {
  outline: 2px solid var(--color-tinta);
}
.esqueceu {
  justify-self: end;
  margin-top: -8px;
  font-size: 13px;
}
.cheio {
  width: 100%;
  margin-top: 4px;
}
.troca {
  margin: 0;
  color: var(--color-tinta-2);
  font-size: 14px;
  text-align: center;
}

/* Celular: o painel vira uma faixa preta em cima e o formulário fica embaixo */
@media (max-width: 767px) {
  .acesso {
    grid-template-columns: 1fr;
    grid-template-rows: auto 1fr;
    overflow-y: auto;
  }
  .painel {
    position: relative;
    grid-row: 1;
    width: auto;
    padding: 28px 20px;
  }
  .marca {
    width: 32px;
    height: 32px;
    margin-bottom: 14px;
  }
  .painel h2 {
    font-size: 24px;
  }
  .painel p {
    font-size: 14px;
  }
  .lado {
    grid-column: 1;
    grid-row: 2;
    overflow: visible;
    padding: 28px 16px;
  }
}
</style>
