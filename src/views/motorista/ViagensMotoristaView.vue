<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { api, type StatusCaminhao } from '../../api'
import { hora } from '../../status'
import PaginaTransp from '../transportadora/PaginaTransp.vue'
import SeloStatus from '../transportadora/SeloStatus.vue'
import { useAtualizar } from '../transportadora/atualizar'

// Viagens do motorista em cartões: a de hoje (em andamento) e as próximas que o operador designou.
type Hoje = { placa: string; status: StatusCaminhao; origem: string; cliente: string; saidaSugerida: string | null; janelaInicio: string | null; janelaFim: string | null; toneladas: number; navio: { nome: string; produto: string } | null } | null
export type AgendaVolta = {
  id: number
  volta: number
  janelaInicio: string
  janelaFim: string
  chegadaPrevista: string
  saidaSugerida: string
  distanciaKm: number
  tempoMin: number
  atrasoTransitoMin: number
  provedor: string
  codigoAcesso: string
  status: 'agendado' | 'na_triagem' | 'liberado' | 'no_terminal' | 'concluido'
  entradaTriagemEm: string | null
  liberadoTriagemEm: string | null
  chegadaTerminalEm: string | null
  concluidoEm: string | null
  fila: { posicao: number; total: number }
  rota?: [number, number][]
}
export type CargaMotorista = {
  id: number
  placa: string
  toneladas: number // por volta
  voltas: number
  data: string | null
  horarios: string[] // saída de cada volta (planejada pelo operador)
  agenda: AgendaVolta[] // cada volta já calculada: rota, janela, saída, fila e código da guarita
  fila: { posicao: number; total: number } // ordem de saída entre os caminhões do pedido (por enquanto)
  pedido: { codigo: string | null; cliente: string; tipoOperacao: string; produto: string; origem: string; navio: string | null; prazo: string | null; terminal: string | null; horasPorVolta: number | null }
}
const { dados, erro, carregando } = useAtualizar(
  async () => {
    const [v, cargas] = await Promise.all([api.get<{ viagem: Hoje }>('/motorista/viagem'), api.get<CargaMotorista[]>('/motorista/cargas')])
    return { hoje: v.viagem, cargas }
  },
  { hoje: null as Hoje, cargas: [] as CargaMotorista[] },
)
const dataLonga = (d: string | null) =>
  d ? new Date(d).toLocaleString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Data a combinar'
const total = computed(() => dados.value.cargas.reduce((s, c) => s + c.toneladas * c.voltas, 0))
</script>

<template>
  <PaginaTransp titulo="Minhas viagens" :sub="`${(dados.hoje ? 1 : 0) + dados.cargas.length} viagens · toque num cartão para ver os detalhes`">
    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
    <p v-else-if="carregando" class="tp-nota">Carregando…</p>

    <section class="tp-secao" aria-labelledby="t-hoje">
      <h2 id="t-hoje">Hoje</h2>
      <div v-if="!dados.hoje" class="tp-vazio"><p>Nenhuma viagem para hoje.</p></div>
      <RouterLink v-else to="/motorista" class="cartao destaque">
        <div class="cabeca">
          <span class="tp-mono placa">{{ dados.hoje.placa }}</span>
          <SeloStatus :status="dados.hoje.status" />
        </div>
        <p class="titulo">{{ dados.hoje.origem }} → porto</p>
        <p class="sub">{{ dados.hoje.cliente }}<template v-if="dados.hoje.navio"> · {{ dados.hoje.navio.produto }} · {{ dados.hoje.navio.nome }}</template></p>
        <dl class="mini">
          <div><dt>Saída</dt><dd class="tp-num">{{ hora(dados.hoje.saidaSugerida) }}</dd></div>
          <div><dt>Janela</dt><dd class="tp-num">{{ dados.hoje.janelaInicio ? `${hora(dados.hoje.janelaInicio)}–${hora(dados.hoje.janelaFim)}` : '—' }}</dd></div>
          <div><dt>Carga</dt><dd class="tp-num">{{ dados.hoje.toneladas }} t</dd></div>
        </dl>
        <span class="ver">Ver viagem →</span>
      </RouterLink>
    </section>

    <section class="tp-secao" aria-labelledby="t-prox">
      <h2 id="t-prox">Próximas <small>{{ dados.cargas.length }} · {{ total.toLocaleString('pt-BR') }} t</small></h2>
      <div v-if="!dados.cargas.length" class="tp-vazio"><p>Nenhuma viagem marcada. Quando o operador te designar num pedido, ela aparece aqui.</p></div>
      <ul v-else class="cartoes">
        <li v-for="c in dados.cargas" :key="c.id">
          <RouterLink :to="`/motorista/viagens/${c.id}`" class="cartao">
            <div class="cabeca">
              <span class="data">{{ dataLonga(c.agenda[0]?.saidaSugerida ?? c.data) }}</span>
              <span class="tp-selo neutro">{{ c.pedido.tipoOperacao === 'exportacao' ? 'Exportação' : 'Importação' }}</span>
            </div>
            <p class="titulo">{{ c.pedido.origem }} → porto</p>
            <p class="tp-nota">{{ c.pedido.cliente }} · {{ c.pedido.produto }} · pedido <span class="tp-mono">{{ c.pedido.codigo }}</span></p>
            <dl class="mini claro">
              <div><dt>Caminhão</dt><dd class="tp-mono">{{ c.placa || 'a definir' }}</dd></div>
              <div><dt>Carga</dt><dd class="tp-num">{{ c.toneladas }} t{{ c.voltas > 1 ? ` × ${c.voltas} voltas` : '' }}</dd></div>
              <div><dt>Fila</dt><dd class="tp-num">{{ c.agenda[0] ? `${c.agenda[0].fila.posicao}º no terminal` : 'a calcular' }}</dd></div>
            </dl>
          </RouterLink>
        </li>
      </ul>
    </section>
  </PaginaTransp>
</template>

<style scoped>
.cartoes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.cartao {
  display: grid;
  gap: 8px;
  height: 100%;
  padding: 20px;
  border: 1px solid var(--color-borda);
  border-radius: 16px;
  background: var(--color-fundo);
  color: inherit;
  text-decoration: none;
  transition: box-shadow 0.2s ease, transform 0.2s ease, border-color 0.2s ease;
}
.cartao:hover,
.cartao:focus-visible {
  border-color: var(--color-tinta);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.08);
  transform: translateY(-2px);
}
.cartao.destaque {
  border: 0;
  background: linear-gradient(180deg, #1f1f1f 0%, #000 100%);
  color: #fff;
}
.cabeca {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.placa,
.data {
  font-weight: 700;
}
.titulo {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}
.sub {
  margin: 0;
  color: #d6d6d6;
}
.cartao .tp-nota {
  margin: 0;
}
.mini {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin: 8px 0 0;
  padding-top: 12px;
  border-top: 1px solid rgb(255 255 255 / 0.15);
}
.mini.claro {
  border-top-color: var(--color-borda);
}
.mini dt {
  color: #a8a8a8;
  font-size: 12px;
}
.mini.claro dt {
  color: var(--color-tinta-2);
}
.mini dd {
  margin: 2px 0 0;
  overflow: hidden;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ver {
  justify-self: end;
  font-weight: 500;
}
</style>
