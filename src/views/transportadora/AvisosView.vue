<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { type AlertaTransp, api, type Membro } from '../../api'
import { useIA } from '../../ia'
import { hora } from '../../status'
import Janela from './Janela.vue'
import PaginaTransp from './PaginaTransp.vue'
import { useAtualizar } from './atualizar'

// Avisos: todos os alertas do dia que tocam a transportadora e o envio de aviso por email aos motoristas.
const { dados, erro, atualizar } = useAtualizar(
  async () => {
    const [alertas, equipe] = await Promise.all([api.get<AlertaTransp[]>('/transportadora/alertas?limite=200'), api.get<Membro[]>('/transportadora/equipe')])
    return { alertas, motoristas: equipe.filter((m) => m.perfil === 'motorista') }
  },
  { alertas: [] as AlertaTransp[], motoristas: [] as Membro[] },
)

const TIPOS: Record<string, string> = { pausa: 'Terminal pausado', retomada: 'Terminal retomou', recalculo: 'Horário recalculado', perdeu_vaga: 'Vaga perdida', via: 'Aviso na estrada' }
const tipo = ref('')
const contagem = computed(() => {
  const m: Record<string, number> = {}
  for (const a of dados.value.alertas) m[a.tipo] = (m[a.tipo] ?? 0) + 1
  return m
})
const filtrados = computed(() => dados.value.alertas.filter((a) => !tipo.value || a.tipo === tipo.value))

// Envio de aviso
const MODELOS = [
  { titulo: 'Terminal pausado', assunto: 'Terminal pausado', mensagem: 'O terminal está pausado. Aguarde na origem: o novo horário de saída vem pelo sistema.' },
  { titulo: 'Novo horário', assunto: 'Seu horário de saída mudou', mensagem: 'Seu horário de saída foi recalculado. Confira o novo horário antes de sair.' },
  { titulo: 'Documentos', assunto: 'Confira seus documentos', mensagem: 'Antes de sair, confira CNH, nota fiscal e o código de acesso da guarita.' },
]
const enviando = ref(false)
const escrevendo = ref(false)
const form = reactive({ todos: true, ids: [] as number[], assunto: '', mensagem: '' })
const msg = ref('')
const falha = ref('')
const usarModelo = (m: (typeof MODELOS)[number]) => Object.assign(form, { assunto: m.assunto, mensagem: m.mensagem })
// IA: a pessoa diz o que aconteceu numa frase e a IA escreve o aviso em linguagem simples
const { ligada: iaLigada } = useIA()
const situacao = ref('')
const escrevendoIA = ref(false)
async function escreverComIA() {
  falha.value = ''
  escrevendoIA.value = true
  try {
    Object.assign(form, await api.post<{ assunto: string; mensagem: string }>('/ia/aviso', { situacao: situacao.value }))
  } catch (e) {
    falha.value = (e as Error).message
  } finally {
    escrevendoIA.value = false
  }
}
async function enviar() {
  const ids = form.todos ? dados.value.motoristas.map((m) => m.id) : form.ids
  if (!ids.length) {
    falha.value = 'Escolha pelo menos um motorista.'
    return
  }
  enviando.value = true
  falha.value = msg.value = ''
  try {
    const r = await api.post<{ enviados: number; falharam: string[] }>('/transportadora/avisos', { motoristaIds: ids, assunto: form.assunto, mensagem: form.mensagem })
    msg.value = `Aviso enviado para ${r.enviados} motorista${r.enviados === 1 ? '' : 's'}.${r.falharam.length ? ` Não foi para: ${r.falharam.join(', ')}.` : ''}`
    Object.assign(form, { assunto: '', mensagem: '', ids: [], todos: true })
    escrevendo.value = false
    await atualizar()
  } catch (e) {
    falha.value = (e as Error).message
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <PaginaTransp titulo="Avisos" sub="Alertas do dia e mensagens para os motoristas">
    <template #acoes>
      <button type="button" class="tp-botao" :disabled="!dados.motoristas.length" @click="escrevendo = true">+ Novo aviso</button>
    </template>

    <p v-if="msg" role="status" class="tp-aviso">{{ msg }}</p>
    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
    <p v-if="!dados.motoristas.length" class="tp-nota">Cadastre motoristas para poder mandar avisos.</p>

    <section class="tp-secao" aria-labelledby="t-alertas">
      <h2 id="t-alertas">Alertas de hoje <small>{{ dados.alertas.length }}</small></h2>
      <div class="tp-chips" role="group" aria-label="Filtrar por tipo">
        <button type="button" class="tp-chip" :aria-pressed="!tipo" @click="tipo = ''">Todos <span class="n">{{ dados.alertas.length }}</span></button>
        <button v-for="(rotulo, t) in TIPOS" :key="t" type="button" class="tp-chip" :aria-pressed="tipo === t" @click="tipo = tipo === t ? '' : t">
          {{ rotulo }} <span class="n">{{ contagem[t] ?? 0 }}</span>
        </button>
      </div>
      <div v-if="!filtrados.length" class="tp-vazio"><p>Nenhum alerta {{ tipo ? 'deste tipo ' : '' }}hoje.</p></div>
      <ol v-else class="tp-cartao tp-lista linha-tempo" aria-live="polite">
        <li v-for="a in filtrados" :key="a.id">
          <span class="quando tp-num">{{ hora(a.hora) }}</span>
          <div>
            <span class="tp-selo" :class="a.tipo === 'pausa' || a.tipo === 'perdeu_vaga' ? 'alerta' : 'neutro'">{{ TIPOS[a.tipo] ?? a.tipo }}</span>
            <p>{{ a.descricao }}</p>
          </div>
        </li>
      </ol>
    </section>

    <Janela v-model="escrevendo" titulo="Novo aviso" sub="Vai por email para os motoristas escolhidos.">
      <div class="modelos">
        <span class="tp-nota">Modelos:</span>
        <button v-for="m in MODELOS" :key="m.titulo" type="button" class="tp-chip" @click="usarModelo(m)">{{ m.titulo }}</button>
      </div>
      <div v-if="iaLigada" class="ia">
        <label class="tp-campo">
          O que aconteceu? A IA escreve o aviso
          <textarea v-model="situacao" rows="2" maxlength="1000" placeholder="Ex.: o terminal parou por chuva até as 14h, quem ainda não saiu espera na origem" />
        </label>
        <div class="ia-linha">
          <button type="button" class="tp-botao-linha peq" :disabled="escrevendoIA || situacao.trim().length < 5" @click="escreverComIA">{{ escrevendoIA ? 'Escrevendo…' : '✦ Escrever com IA' }}</button>
        </div>
      </div>
      <form class="tp-form coluna" @submit.prevent="enviar">
        <fieldset class="destinos">
          <legend class="tp-campo">Para</legend>
          <label class="tp-checar"><input v-model="form.todos" type="checkbox" /> Todos os motoristas ({{ dados.motoristas.length }})</label>
          <template v-if="!form.todos">
            <label v-for="m in dados.motoristas" :key="m.id" class="tp-checar"><input v-model="form.ids" type="checkbox" :value="m.id" /> {{ m.nome }}</label>
          </template>
        </fieldset>
        <label class="tp-campo">Assunto <input v-model="form.assunto" required maxlength="120" /></label>
        <label class="tp-campo">Mensagem <textarea v-model="form.mensagem" required maxlength="2000" rows="5" /></label>
        <p v-if="falha" role="alert" class="tp-erro">{{ falha }}</p>
        <div><button class="tp-botao" :disabled="enviando">{{ enviando ? 'Enviando…' : 'Enviar aviso' }}</button></div>
      </form>
    </Janela>
  </PaginaTransp>
</template>

<style scoped>
.linha-tempo {
  padding-top: 8px;
  padding-bottom: 8px;
}
.linha-tempo li {
  display: grid;
  grid-template-columns: 56px 1fr;
  gap: 12px;
}
.quando {
  font-weight: 700;
}
.linha-tempo p {
  margin: 6px 0 0;
}
.modelos {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.destinos {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  border: 0;
}
.destinos legend {
  margin-bottom: 4px;
}
textarea {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid transparent;
  border-radius: 12px;
  background: var(--color-fundo-2);
  color: var(--color-tinta);
  font: inherit;
  font-size: 14px;
  resize: vertical;
}
textarea:focus {
  border-color: var(--color-tinta);
  outline: none;
  background: var(--color-fundo);
}

.ia {
  display: grid;
  gap: 8px;
  padding: 14px;
  border: 1.5px dashed var(--color-borda);
  border-radius: 14px;
  background: var(--color-fundo-2);
}
.ia textarea {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--color-borda);
  border-radius: 12px;
  background: var(--color-fundo);
  font: inherit;
  font-size: 14px;
  resize: vertical;
}
.ia-linha {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
</style>
