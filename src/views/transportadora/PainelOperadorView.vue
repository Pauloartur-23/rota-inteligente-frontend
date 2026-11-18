<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { type AlertaTransp, api, type Membro, type Viagem, type Viagens } from '../../api'
import { hora } from '../../status'
import { useSessao } from '../../stores/sessao'
import PaginaTransp from './PaginaTransp.vue'
import SeloStatus from './SeloStatus.vue'
import { useAtualizar } from './atualizar'

// Painel do operador: o trabalho do dia é pôr um motorista em cada viagem antes da saída.
const sessao = useSessao()
const { dados, erro, atualizar } = useAtualizar(
  async () => {
    const [v, equipe, alertas] = await Promise.all([
      api.get<Viagens>('/transportadora/viagens'),
      api.get<Membro[]>('/transportadora/equipe'),
      api.get<AlertaTransp[]>('/transportadora/alertas'),
    ])
    return { ...v, motoristas: equipe.filter((m) => m.perfil === 'motorista'), alertas }
  },
  { agora: '', viagens: [] as Viagem[], motoristas: [] as Membro[], alertas: [] as AlertaTransp[] },
)

const ms = (d: string | null) => (d ? +new Date(d) : Infinity)
// Viagens que ainda vão sair e estão sem motorista, da saída mais próxima para a mais distante
const fila = computed(() =>
  dados.value.viagens
    .filter((v) => !v.motoristaId && ['na_fila_empresa', 'liberado'].includes(v.status))
    .sort((a, b) => ms(a.saidaSugerida) - ms(b.saidaSugerida)),
)
const livres = computed(() => dados.value.motoristas.filter((m) => m.situacao === 'livre'))
const proximaHora = computed(() => {
  const agora = +new Date(dados.value.agora || 0)
  return dados.value.viagens.filter((v) => v.status === 'liberado' && v.saidaSugerida && ms(v.saidaSugerida) - agora <= 3_600_000).length
})
const metricas = computed(() => [
  { rotulo: 'Viagens sem motorista', valor: fila.value.length, destaque: true },
  { rotulo: 'Saem na próxima hora', valor: proximaHora.value },
  { rotulo: 'Motoristas livres', valor: livres.value.length },
  { rotulo: 'Atrasadas ou sem vaga', valor: dados.value.viagens.filter((v) => v.status === 'atrasado' || v.status === 'perdeu_vaga').length },
])

// Motoristas livres primeiro na lista de escolha
const opcoes = computed(() => [...dados.value.motoristas].sort((a, b) => Number(b.situacao === 'livre') - Number(a.situacao === 'livre') || a.nome.localeCompare(b.nome)))
const escolha = reactive<Record<number, number | null>>({})
const salvando = ref<number | null>(null)
const msg = ref('')
const falha = ref('')
async function atribuir(v: Viagem) {
  const id = escolha[v.id]
  if (!id) return
  salvando.value = v.id
  msg.value = falha.value = ''
  try {
    await api.post(`/transportadora/viagens/${v.id}/motorista`, { motoristaId: id })
    msg.value = `${dados.value.motoristas.find((m) => m.id === id)?.nome} vai no caminhão ${v.placa}.`
    delete escolha[v.id]
    await atualizar()
  } catch (e) {
    falha.value = (e as Error).message
  } finally {
    salvando.value = null
  }
}
</script>

<template>
  <PaginaTransp titulo="Painel do operador">
    <template #sub>{{ sessao.usuario?.organizacao?.nome }}<span v-if="dados.agora"> · relógio da operação {{ hora(dados.agora) }}</span></template>
    <template #acoes>
      <RouterLink to="/transportadora/agenda" class="tp-botao">Ver agenda</RouterLink>
    </template>

    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
    <p v-if="msg" role="status" class="tp-aviso">{{ msg }}</p>
    <p v-if="falha" role="alert" class="tp-erro">{{ falha }}</p>

    <dl class="tp-grade metricas">
      <div v-for="m in metricas" :key="m.rotulo" class="tp-metrica" :class="{ destaque: m.destaque }"><dt>{{ m.rotulo }}</dt><dd>{{ m.valor }}</dd></div>
    </dl>

    <section class="tp-secao" aria-labelledby="t-fila">
      <h2 id="t-fila">Atribuir motoristas <small>da saída mais próxima para a mais distante</small></h2>
      <div v-if="!fila.length" class="tp-vazio"><p>Todas as viagens que vão sair já têm motorista.</p></div>
      <div v-else-if="!dados.motoristas.length" class="tp-vazio">
        <p>Nenhum motorista cadastrado ainda.</p>
        <RouterLink to="/transportadora/motoristas" class="tp-botao">Ver motoristas</RouterLink>
      </div>
      <ul v-else class="tp-cartao tp-lista">
        <li v-for="v in fila" :key="v.id" class="item">
          <div class="info">
            <strong class="tp-num saida">{{ v.saidaSugerida ? hora(v.saidaSugerida) : 'Sem cota' }}</strong>
            <span class="tp-mono">{{ v.placa }}</span>
            <span class="tp-nota">{{ v.origem }} · {{ v.cliente }}<span v-if="v.janelaInicio"> · janela {{ hora(v.janelaInicio) }}</span></span>
          </div>
          <SeloStatus :status="v.status" />
          <form class="atribuir" @submit.prevent="atribuir(v)">
            <label class="tp-campo">
              <span class="sr-only">Motorista para {{ v.placa }}</span>
              <select v-model="escolha[v.id]">
                <option :value="undefined" disabled>Escolha o motorista</option>
                <option v-for="m in opcoes" :key="m.id" :value="m.id">{{ m.nome }}{{ m.situacao === 'livre' ? ' · livre' : m.caminhao ? ` · hoje no ${m.caminhao.placa}` : '' }}</option>
              </select>
            </label>
            <button class="tp-botao peq" :disabled="!escolha[v.id] || salvando === v.id">{{ salvando === v.id ? 'Salvando…' : 'Atribuir' }}</button>
          </form>
        </li>
      </ul>
    </section>

    <section class="tp-cartao" aria-labelledby="t-alertas">
      <h2 id="t-alertas">Alertas recentes</h2>
      <p v-if="!dados.alertas.length" class="tp-nota">Nenhum alerta hoje.</p>
      <ul v-else class="tp-lista">
        <li v-for="a in dados.alertas.slice(0, 6)" :key="a.id"><strong class="tp-num">{{ hora(a.hora) }}</strong> {{ a.descricao }}</li>
      </ul>
      <RouterLink to="/transportadora/avisos" class="tp-link">Ver todos os avisos</RouterLink>
    </section>
  </PaginaTransp>
</template>

<style scoped>
.item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
}
.info {
  display: flex;
  flex: 1 1 260px;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
  min-width: 0;
}
.saida {
  font-size: 18px;
}
.atribuir {
  display: flex;
  flex: 1 1 280px;
  align-items: center;
  gap: 8px;
}
.atribuir .tp-campo {
  flex: 1;
}
.tp-link {
  justify-self: start;
}
</style>
