<script setup lang="ts">
// Configurações (perfil): foto, quem sou eu, atalhos, meus dados e contato, segurança (trocar senha) e sair.
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import { ICONES } from '../marcadores'
import { useSessao } from '../stores/sessao'

const sessao = useSessao()
const router = useRouter()
const u = computed(() => sessao.usuario)

const PERFIS: Record<string, string> = {
  admin: 'Administração do porto',
  terminal: 'Terminal',
  triagem: 'Pátio de triagem',
  transportadora: 'Transportadora',
  operador: 'Operador da transportadora',
  motorista: 'Motorista',
  cliente: 'Cliente',
}
const iniciais = computed(() =>
  (u.value?.nome ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join(''),
)

// Atalhos de cada perfil (o que essa pessoa abre todo dia)
const ATALHOS: Record<string, { to: string; rotulo: string; texto: string; icone: string }[]> = {
  admin: [
    { to: '/porto/fila', rotulo: 'Fila no mapa', texto: 'Todos os caminhões, com filtros', icone: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14' },
    { to: '/porto/cadastros', rotulo: 'Aprovar cadastros', texto: 'Terminais, triagens e transportadoras', icone: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 11l2 2 4-4' },
    { to: '/porto/locais', rotulo: 'Locais e rotas', texto: 'Pontos no mapa e simular trajeto', icone: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z' },
    { to: '/porto/cotas', rotulo: 'Cotas dos terminais', texto: 'Quanto cada terminal recebe por dia', icone: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
  ],
  terminal: [
    { to: '/terminal/fila', rotulo: 'Fila do terminal', texto: 'Os caminhões que vêm para cá', icone: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14' },
    { to: '/terminal/cotas', rotulo: 'Cotas e imprevistos', texto: 'Dividir cotas, pausar e retomar', icone: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
  ],
  transportadora: [{ to: '/transportadora', rotulo: 'Área da transportadora', texto: 'Viagens, pedidos e equipe', icone: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0' }],
}
const atalhos = computed(() => [...(ATALHOS[u.value?.perfil ?? ''] ?? []), { to: '/mapa', rotulo: 'Mapa da operação', texto: 'A operação ao vivo', icone: ICONES.porto }])

// ---------- Dados ----------
const nome = ref('')
const info = reactive({ telefone: '', cargo: '', cidade: '', sobre: '' })
watch(
  u,
  (x) => {
    nome.value = x?.nome ?? ''
    Object.assign(info, { telefone: '', cargo: '', cidade: '', sobre: '', ...x?.info })
  },
  { immediate: true },
)
const salvandoNome = ref(false)
const avisoDados = ref('')
async function salvarNome() {
  salvandoNome.value = true
  avisoDados.value = ''
  try {
    await sessao.atualizarPerfil({ nome: nome.value.trim(), ...info })
    avisoDados.value = 'Dados salvos.'
  } catch (e) {
    avisoDados.value = (e as Error).message
  } finally {
    salvandoNome.value = false
  }
}

// ---------- Foto de perfil ----------
// Reduz no navegador para 256 × 256 (corte quadrado do centro) e manda como JPEG pequeno
const entradaFoto = ref<HTMLInputElement>()
const avisoFoto = ref('')
async function escolherFoto(e: Event) {
  const arq = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!arq) return
  avisoFoto.value = ''
  if (!arq.type.startsWith('image/')) {
    avisoFoto.value = 'Escolha um arquivo de imagem.'
    return
  }
  try {
    const img = await createImageBitmap(arq)
    const lado = Math.min(img.width, img.height)
    const tela = document.createElement('canvas')
    tela.width = tela.height = 256
    tela.getContext('2d')!.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, 256, 256)
    await sessao.atualizarPerfil({ foto: tela.toDataURL('image/jpeg', 0.85) })
    avisoFoto.value = 'Foto atualizada.'
  } catch (err) {
    avisoFoto.value = (err as Error).message || 'Não deu para ler essa imagem.'
  }
}
async function tirarFoto() {
  await sessao.atualizarPerfil({ foto: null })
  avisoFoto.value = 'Foto removida.'
}

// ---------- Segurança ----------
const senha = reactive({ atual: '', nova: '', confirma: '' })
const salvandoSenha = ref(false)
const avisoSenha = ref<{ ok: boolean; texto: string } | null>(null)
const senhaFraca = computed(() => senha.nova.length > 0 && senha.nova.length < 8)
const naoConfere = computed(() => senha.confirma.length > 0 && senha.confirma !== senha.nova)
async function trocarSenha() {
  if (senhaFraca.value || naoConfere.value) return
  salvandoSenha.value = true
  avisoSenha.value = null
  try {
    await api.post('/auth/senha', { atual: senha.atual, nova: senha.nova })
    Object.assign(senha, { atual: '', nova: '', confirma: '' })
    avisoSenha.value = { ok: true, texto: 'Senha trocada. Os outros aparelhos vão precisar entrar de novo.' }
  } catch (e) {
    avisoSenha.value = { ok: false, texto: (e as Error).message }
  } finally {
    salvandoSenha.value = false
  }
}

async function sair() {
  await sessao.sair()
  router.push('/login')
}
</script>

<template>
  <main v-if="u" class="sem-barra overflow-y-auto">
    <div class="mx-auto flex max-w-[880px] flex-col gap-6 px-4 py-8">
      <!-- Quem sou -->
      <header class="flex flex-wrap items-center gap-5">
        <div class="foto">
          <img v-if="u.foto" :src="u.foto" alt="Sua foto de perfil" class="size-24 rounded-full object-cover" />
          <span v-else class="grid size-24 shrink-0 place-items-center rounded-full bg-tinta text-[30px] font-bold text-white" aria-hidden="true">{{ iniciais }}</span>
          <button type="button" class="trocar" :aria-label="u.foto ? 'Trocar a foto de perfil' : 'Pôr uma foto de perfil'" @click="entradaFoto?.click()">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" class="fill-none stroke-current stroke-2">
              <path d="M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" stroke-linejoin="round" />
            </svg>
          </button>
          <input ref="entradaFoto" type="file" accept="image/*" class="sr-only" tabindex="-1" @change="escolherFoto" />
        </div>
        <div class="min-w-0 flex-1">
          <h1 class="truncate text-[28px] leading-tight font-bold">{{ u.nome }}</h1>
          <p class="truncate text-[15px] text-tinta-2">{{ u.email }}</p>
          <div class="mt-2 flex flex-wrap gap-2">
            <span class="rounded-lg bg-tinta px-2.5 py-1 text-[12px] font-medium text-white">{{ PERFIS[u.perfil] ?? u.perfil }}</span>
            <span v-if="u.organizacao" class="rounded-lg bg-fundo-3 px-2.5 py-1 text-[12px] font-medium text-tinta-2">{{ u.organizacao.nome }}</span>
          </div>
          <p v-if="u.info?.cargo || u.info?.cidade" class="mt-2 text-[14px] text-tinta-2">{{ [u.info?.cargo, u.info?.cidade].filter(Boolean).join(' · ') }}</p>
          <p class="mt-2 flex flex-wrap items-center gap-3 text-[13px]">
            <button type="button" class="underline" @click="entradaFoto?.click()">{{ u.foto ? 'Trocar foto' : 'Pôr foto' }}</button>
            <button v-if="u.foto" type="button" class="underline text-tinta-2" @click="tirarFoto">Tirar foto</button>
            <span v-if="avisoFoto" class="text-tinta-2" role="status">{{ avisoFoto }}</span>
          </p>
        </div>
        <button class="botao-2" @click="sair">
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" class="fill-none stroke-current stroke-[1.8]">
            <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          Sair
        </button>
      </header>

      <!-- Atalhos -->
      <section aria-labelledby="t-atalhos">
        <h2 id="t-atalhos" class="mb-3 text-[18px] font-bold">Atalhos</h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <RouterLink v-for="a in atalhos" :key="a.to" :to="a.to" class="flex items-center gap-3 rounded-xl bg-fundo-2 p-4 transition-colors hover:bg-fundo-3">
            <span class="grid size-10 shrink-0 place-items-center rounded-lg bg-fundo">
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" class="fill-none stroke-current stroke-[1.8]">
                <path :d="a.icone" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </span>
            <span class="min-w-0">
              <span class="block font-medium">{{ a.rotulo }}</span>
              <span class="block truncate text-[13px] text-tinta-2">{{ a.texto }}</span>
            </span>
          </RouterLink>
        </div>
      </section>

      <!-- Dados -->
      <section class="rounded-xl border border-borda" aria-labelledby="t-dados">
        <div class="border-b border-borda p-5">
          <h2 id="t-dados" class="text-[18px] font-bold">Meus dados</h2>
          <p class="text-[14px] text-tinta-2">Nome, contato e um pouco sobre você. O email é o seu login e só muda pelo porto.</p>
        </div>
        <form class="grid gap-4 p-5 sm:grid-cols-2" @submit.prevent="salvarNome">
          <label class="flex flex-col gap-1.5 sm:col-span-2">
            <span class="rotulo">Nome</span>
            <input v-model="nome" class="campo" required maxlength="120" autocomplete="name" />
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="rotulo">Email</span>
            <input :value="u.email" class="campo text-tinta-2" disabled />
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="rotulo">Perfil</span>
            <input :value="PERFIS[u.perfil] ?? u.perfil" class="campo text-tinta-2" disabled />
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="rotulo">Telefone</span>
            <input v-model="info.telefone" class="campo" type="tel" maxlength="30" autocomplete="tel" placeholder="(47) 99999-0000" />
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="rotulo">Cargo ou função</span>
            <input v-model="info.cargo" class="campo" maxlength="80" placeholder="Ex.: Gerente de logística" />
          </label>
          <label class="flex flex-col gap-1.5 sm:col-span-2">
            <span class="rotulo">Cidade</span>
            <input v-model="info.cidade" class="campo" maxlength="120" autocomplete="address-level2" />
          </label>
          <label class="flex flex-col gap-1.5 sm:col-span-2">
            <span class="rotulo">Sobre</span>
            <textarea v-model="info.sobre" class="campo h-24 py-2" maxlength="500" placeholder="Uma frase sobre você ou sua empresa" />
          </label>
          <div class="flex items-center gap-3 sm:col-span-2">
            <button class="botao" :disabled="salvandoNome || !nome.trim()">{{ salvandoNome ? 'Salvando…' : 'Salvar dados' }}</button>
            <span v-if="avisoDados" class="text-[14px] text-tinta-2" role="status">{{ avisoDados }}</span>
          </div>
        </form>
      </section>

      <!-- Segurança -->
      <section class="rounded-xl border border-borda" aria-labelledby="t-seg">
        <div class="border-b border-borda p-5">
          <h2 id="t-seg" class="text-[18px] font-bold">Segurança</h2>
          <p class="text-[14px] text-tinta-2">Troque a senha que chegou por email por uma sua.</p>
        </div>
        <form class="grid gap-4 p-5 sm:grid-cols-2" @submit.prevent="trocarSenha">
          <label class="flex flex-col gap-1.5 sm:col-span-2">
            <span class="rotulo">Senha atual</span>
            <input v-model="senha.atual" class="campo" type="password" required autocomplete="current-password" />
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="rotulo">Senha nova</span>
            <input v-model="senha.nova" class="campo" type="password" required minlength="8" autocomplete="new-password" :aria-invalid="senhaFraca" />
            <span class="text-[12px]" :class="senhaFraca ? 'text-perigo' : 'text-tinta-3'">Pelo menos 8 caracteres</span>
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="rotulo">Repita a senha nova</span>
            <input v-model="senha.confirma" class="campo" type="password" required autocomplete="new-password" :aria-invalid="naoConfere" />
            <span v-if="naoConfere" class="text-[12px] text-perigo">As duas não são iguais</span>
          </label>
          <div class="flex flex-wrap items-center gap-3 sm:col-span-2">
            <button class="botao" :disabled="salvandoSenha || !senha.atual || senhaFraca || naoConfere || !senha.confirma">
              {{ salvandoSenha ? 'Trocando…' : 'Trocar senha' }}
            </button>
            <span v-if="avisoSenha" class="text-[14px]" :class="avisoSenha.ok ? 'text-sucesso' : 'text-perigo'" role="status">{{ avisoSenha.texto }}</span>
          </div>
        </form>
      </section>
    </div>
  </main>
</template>

<style scoped>
.foto {
  position: relative;
  flex-shrink: 0;
}
.trocar {
  position: absolute;
  right: -2px;
  bottom: -2px;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border: 3px solid #fff;
  border-radius: 50%;
  background: #000;
  color: #fff;
}
</style>
