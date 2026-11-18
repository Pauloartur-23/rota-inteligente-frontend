<script setup lang="ts">
// Agenda do terminal: as voltas dos pedidos agendadas para um dia, na ordem de chegada (a fila do dia),
// com a ocupação de cada janela de 1 h contra a descarga por hora do terminal.
import { computed, ref } from 'vue'
import { api } from '../../api'
import Icone from '../../components/Icone.vue'
import PaginaTransp from '../transportadora/PaginaTransp.vue'
import { useAtualizar } from '../transportadora/atualizar'

type Chegada = {
  id: number
  posicao: number
  volta: number
  placa: string
  motorista: string | null
  pedido: string | null
  cliente: string
  produto: string
  transportadora: string | null
  toneladas: number
  saidaSugerida: string
  chegadaPrevista: string
  janelaInicio: string
  distanciaKm: number
  codigoAcesso: string
}
type Agenda = { terminal: { nome: string; porHora: number }; dia: string; dias: string[]; fila: Chegada[] }

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const dia = ref(iso(new Date()))
const { dados, erro, atualizar } = useAtualizar(() => api.get<Agenda>(`/terminal/agenda?dia=${dia.value}`), null as Agenda | null)
function irPara(d: string) {
  dia.value = d
  atualizar()
}
const somar = (n: number) => {
  const d = new Date(dia.value + 'T12:00:00')
  d.setDate(d.getDate() + n)
  irPara(iso(d))
}
const hh = (d: string) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const curto = (d: string) => new Date(d).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })

// ocupação por janela de 1 h
const janelas = computed(() => {
  const m = new Map<string, number>()
  for (const c of dados.value?.fila ?? []) m.set(c.janelaInicio, (m.get(c.janelaInicio) ?? 0) + 1)
  return [...m].sort(([a], [b]) => +new Date(a) - +new Date(b))
})
const toneladas = computed(() => (dados.value?.fila ?? []).reduce((s, c) => s + c.toneladas, 0))
const busca = ref('')
const lista = computed(() => {
  const q = busca.value.trim().toLowerCase()
  return (dados.value?.fila ?? []).filter((c) => !q || [c.placa, c.motorista, c.pedido, c.cliente, c.transportadora, c.codigoAcesso].some((x) => x?.toLowerCase().includes(q)))
})
</script>

<template>
  <PaginaTransp titulo="Agenda" :sub="dados ? `${dados.terminal.nome} · descarga de ${dados.terminal.porHora} caminhões por hora` : 'Caminhões agendados por dia'">
    <template #acoes>
      <button type="button" class="tp-botao-linha" aria-label="Dia anterior" @click="somar(-1)"><Icone nome="angle-small-left" class="text-[18px]" /></button>
      <input v-model="dia" type="date" class="dia" aria-label="Dia" @change="atualizar()" />
      <button type="button" class="tp-botao-linha" aria-label="Próximo dia" @click="somar(1)"><Icone nome="angle-small-right" class="text-[18px]" /></button>
    </template>

    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>

    <div v-if="dados?.dias.length" class="tp-chips" role="group" aria-label="Dias com caminhões agendados">
      <button v-for="d in dados.dias.slice(0, 10)" :key="d" type="button" class="tp-chip" :aria-pressed="iso(new Date(d)) === dia" @click="irPara(iso(new Date(d)))">{{ curto(d) }}</button>
    </div>

    <div class="tp-grade g3">
      <dl class="tp-metrica destaque"><dt>Chegadas no dia</dt><dd>{{ dados?.fila.length ?? 0 }}</dd></dl>
      <dl class="tp-metrica"><dt>Toneladas</dt><dd>{{ toneladas.toLocaleString('pt-BR') }} t</dd></dl>
      <dl class="tp-metrica"><dt>Primeira chegada</dt><dd>{{ dados?.fila[0] ? hh(dados.fila[0].chegadaPrevista) : '—' }}</dd></dl>
    </div>

    <section v-if="janelas.length" class="tp-secao" aria-labelledby="t-jan">
      <h2 id="t-jan">Ocupação das janelas</h2>
      <ul class="janelas">
        <li v-for="[j, n] in janelas" :key="j">
          <span class="tp-num">{{ hh(j) }}</span>
          <span class="tp-trilho" role="img" :aria-label="`${n} de ${dados!.terminal.porHora}`"><div :style="{ width: `${Math.min(100, (n / dados!.terminal.porHora) * 100)}%` }" /></span>
          <span class="tp-num">{{ n }}/{{ dados!.terminal.porHora }}</span>
        </li>
      </ul>
    </section>

    <section class="tp-secao" aria-labelledby="t-fila">
      <h2 id="t-fila">Fila do dia <small>{{ lista.length }}</small></h2>
      <input v-model="busca" type="search" class="busca" placeholder="Buscar placa, motorista, pedido ou código" aria-label="Buscar na fila" />
      <div v-if="!lista.length" class="tp-vazio"><p>Nenhum caminhão agendado para este dia.</p></div>
      <div v-else class="tp-tabela">
        <table>
          <thead>
            <tr><th>Fila</th><th>Chegada</th><th>Placa</th><th>Motorista</th><th>Pedido</th><th>Transportadora</th><th>Carga</th><th>Saída</th><th>Guarita</th></tr>
          </thead>
          <tbody>
            <tr v-for="c in lista" :key="c.id">
              <td class="tp-num"><strong>{{ c.posicao }}º</strong></td>
              <td class="tp-num">{{ hh(c.chegadaPrevista) }}</td>
              <td class="tp-mono">{{ c.placa }}</td>
              <td>{{ c.motorista ?? '—' }}</td>
              <td><span class="tp-mono">{{ c.pedido }}</span><br /><small class="tp-fraco">{{ c.cliente }} · {{ c.volta }}ª volta</small></td>
              <td>{{ c.transportadora ?? '—' }}</td>
              <td class="tp-num">{{ c.toneladas }} t {{ c.produto.toLowerCase() }}</td>
              <td class="tp-num">{{ hh(c.saidaSugerida) }}<br /><small class="tp-fraco">{{ Math.round(c.distanciaKm) }} km</small></td>
              <td class="tp-mono">{{ c.codigoAcesso }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </PaginaTransp>
</template>

<style scoped>
.dia {
  height: 44px;
  padding: 0 12px;
  border: 1px solid var(--color-borda);
  border-radius: 999px;
  background: var(--color-fundo);
  font: inherit;
}
.janelas {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.janelas li {
  display: grid;
  grid-template-columns: 52px 1fr 52px;
  align-items: center;
  gap: 12px;
}
.busca {
  width: min(100%, 420px);
  height: 40px;
  padding: 0 14px;
  border: 1px solid var(--color-borda);
  border-radius: 12px;
  background: var(--color-fundo);
  font: inherit;
}
</style>
