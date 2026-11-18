<script setup lang="ts">
import Icone from '../../components/Icone.vue'
// Porto: cadastro das transportadoras. Apagar leva junto os caminhões dela (cascade) e devolve as cotas ao pool.
import { computed, reactive, ref } from 'vue'
import { api, type Transportadora } from '../../api'
import { useOperacao } from '../../stores/operacao'
import { usePainel } from '../../stores/painel'

const p = usePainel()
const op = useOperacao()

const busca = ref('')
const lista = computed(() => {
  const t = busca.value.trim().toLowerCase()
  return p.transportadoras.filter((x) => !t || `${x.nome} ${x.cnpj} ${x.cidade}`.toLowerCase().includes(t))
})
const cotaTotal = (t: Transportadora) => t.cotas.reduce((s, c) => s + c.quantidade, 0)

// ---------- Formulário (criar e editar) ----------
const VAZIO = { nome: '', cnpj: '', rntrc: '', cidade: '', telefone: '', email: '' }
const form = reactive({ ...VAZIO })
const editando = ref<number | null>(null)
const aberto = ref(false)
const salvando = ref(false)
const erroForm = ref('')
const aviso = ref('')

function novo() {
  Object.assign(form, VAZIO)
  editando.value = null
  erroForm.value = ''
  aberto.value = true
}
function editar(t: Transportadora) {
  Object.assign(form, { nome: t.nome, cnpj: t.cnpj, rntrc: t.rntrc, cidade: t.cidade, telefone: t.telefone, email: t.email })
  editando.value = t.id
  erroForm.value = ''
  aberto.value = true
}

/** Máscara de CNPJ enquanto digita: 00.000.000/0000-00 */
function mascararCnpj() {
  const d = form.cnpj.replace(/\D/g, '').slice(0, 14)
  form.cnpj = d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2')
}

async function salvar() {
  salvando.value = true
  erroForm.value = ''
  try {
    if (editando.value) await api.put(`/transportadoras/${editando.value}`, form)
    else await api.post('/transportadoras', form)
    aviso.value = editando.value ? `${form.nome} atualizada.` : `${form.nome} cadastrada. O terminal já pode dar cotas a ela.`
    aberto.value = false
    await Promise.all([p.carregar(), op.carregar()])
  } catch (e) {
    erroForm.value = (e as Error).message
  } finally {
    salvando.value = false
  }
}

// ---------- Exclusão (cascade) ----------
const dialogo = ref<HTMLDialogElement>()
const apagando = ref<Transportadora | null>(null)
const ocupado = ref(false)
function pedirExclusao(t: Transportadora) {
  apagando.value = t
  dialogo.value?.showModal()
}
async function confirmarExclusao() {
  const t = apagando.value
  if (!t) return
  ocupado.value = true
  try {
    const r = await api.del<{ caminhoesRemovidos: number; cotasDevolvidas: number }>(`/transportadoras/${t.id}`)
    aviso.value = `${t.nome} removida: ${r.caminhoesRemovidos} caminhões saíram da fila e ${r.cotasDevolvidas} cotas voltaram ao pool.`
    dialogo.value?.close()
    await Promise.all([p.carregar(), op.carregar()])
  } catch (e) {
    aviso.value = (e as Error).message
    dialogo.value?.close()
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <div class="mx-auto flex max-w-[1100px] flex-col gap-5">
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-[22px] font-bold">Transportadoras</h1>
        <p class="text-[14px] text-tinta-2">Quem leva a carga até o porto. O terminal divide as cotas dele entre elas.</p>
      </div>
      <div class="flex gap-2">
        <input v-model="busca" class="campo w-[220px]" type="search" placeholder="Buscar nome, CNPJ ou cidade" aria-label="Buscar transportadora" />
        <button class="botao" @click="novo">+ Nova transportadora</button>
      </div>
    </header>

    <p v-if="aviso" class="flex items-center justify-between gap-3 rounded-lg bg-fundo-2 px-4 py-3 text-[14px]" role="status">
      {{ aviso }}<button class="text-tinta-3" aria-label="Fechar aviso" @click="aviso = ''"><Icone nome="cross-small" class="text-[18px]" /></button>
    </p>

    <!-- Formulário -->
    <form v-if="aberto" class="grid gap-4 rounded-xl border border-borda p-5 sm:grid-cols-2" @submit.prevent="salvar">
      <p class="text-[18px] font-bold sm:col-span-2">{{ editando ? 'Editar transportadora' : 'Nova transportadora' }}</p>
      <label class="flex flex-col gap-1.5 sm:col-span-2">
        <span class="rotulo">Razão social *</span><input v-model="form.nome" class="campo" required maxlength="120" />
      </label>
      <label class="flex flex-col gap-1.5">
        <span class="rotulo">CNPJ *</span>
        <input v-model="form.cnpj" class="campo font-mono" required inputmode="numeric" placeholder="00.000.000/0000-00" @input="mascararCnpj" />
      </label>
      <label class="flex flex-col gap-1.5">
        <span class="rotulo">RNTRC (ANTT)</span><input v-model="form.rntrc" class="campo font-mono" maxlength="20" />
      </label>
      <label class="flex flex-col gap-1.5">
        <span class="rotulo">Cidade</span><input v-model="form.cidade" class="campo" maxlength="120" />
      </label>
      <label class="flex flex-col gap-1.5">
        <span class="rotulo">Telefone</span><input v-model="form.telefone" class="campo" type="tel" maxlength="30" />
      </label>
      <label class="flex flex-col gap-1.5 sm:col-span-2">
        <span class="rotulo">Email</span><input v-model="form.email" class="campo" type="email" maxlength="120" />
      </label>
      <p v-if="erroForm" class="text-[14px] text-perigo sm:col-span-2" role="alert">{{ erroForm }}</p>
      <div class="flex gap-2 sm:col-span-2">
        <button class="botao" :disabled="salvando">{{ salvando ? 'Salvando…' : editando ? 'Salvar alterações' : 'Cadastrar' }}</button>
        <button type="button" class="botao-2" @click="aberto = false">Cancelar</button>
      </div>
    </form>

    <!-- Lista -->
    <div class="overflow-x-auto rounded-xl border border-borda">
      <table class="w-full text-left text-[14px]">
        <thead class="bg-fundo-2 text-[12px] text-tinta-3">
          <tr>
            <th class="px-4 py-3 font-medium">Transportadora</th>
            <th class="px-4 py-3 font-medium">CNPJ</th>
            <th class="px-4 py-3 font-medium">RNTRC</th>
            <th class="px-4 py-3 text-right font-medium">Caminhões</th>
            <th class="px-4 py-3 text-right font-medium">Cotas/dia</th>
            <th class="px-4 py-3"><span class="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="t in lista" :key="t.id" class="border-t border-borda">
            <td class="px-4 py-3">
              <p class="font-medium">{{ t.nome }}</p>
              <p class="text-[13px] text-tinta-3">{{ [t.cidade, t.email].filter(Boolean).join(' · ') }}</p>
            </td>
            <td class="px-4 py-3 font-mono text-[13px] whitespace-nowrap">{{ t.cnpj }}</td>
            <td class="px-4 py-3 font-mono text-[13px]">{{ t.rntrc || '—' }}</td>
            <td class="num px-4 py-3 text-right">{{ t.caminhoes }}</td>
            <td class="num px-4 py-3 text-right">{{ cotaTotal(t) || '—' }}</td>
            <td class="px-4 py-3">
              <div class="flex justify-end gap-2">
                <button class="pilula" @click="editar(t)">Editar</button>
                <button class="pilula text-perigo" @click="pedirExclusao(t)">Excluir</button>
              </div>
            </td>
          </tr>
          <tr v-if="!lista.length">
            <td colspan="6" class="px-4 py-8 text-center text-tinta-2">{{ p.transportadoras.length ? 'Nenhuma transportadora encontrada.' : 'Nenhuma transportadora cadastrada.' }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <dialog ref="dialogo" class="m-auto w-[min(440px,calc(100%-32px))] rounded-xl p-6 shadow-flutuante backdrop:bg-black/40" @close="apagando = null">
      <template v-if="apagando">
        <p class="text-[18px] font-bold">Excluir {{ apagando.nome }}?</p>
        <p class="mt-2 text-[14px] text-tinta-2">
          Isto apaga junto os <strong class="text-tinta">{{ apagando.caminhoes }} caminhões</strong> dela, com rotas e posição na fila. As cotas que eles iam usar voltam
          para o pool do terminal. Não dá para desfazer.
        </p>
        <div class="mt-5 flex justify-end gap-2">
          <button class="botao-2" @click="dialogo?.close()">Cancelar</button>
          <button class="botao bg-perigo" :disabled="ocupado" @click="confirmarExclusao">{{ ocupado ? 'Excluindo…' : 'Excluir tudo' }}</button>
        </div>
      </template>
    </dialog>
  </div>
</template>
