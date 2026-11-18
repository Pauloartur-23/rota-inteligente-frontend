<script setup lang="ts">
import { computed, ref } from 'vue'
import { api, type Viagem, type Viagens } from '../../api'
import { hora } from '../../status'
import PaginaTransp from './PaginaTransp.vue'
import SeloStatus from './SeloStatus.vue'
import { useAtualizar } from './atualizar'

// Agenda do dia: cada caminhão com cota numa linha do tempo. Cinza = viagem (da saída até a janela),
// preto = janela no terminal; a linha vertical é o relógio da operação.
const { dados, erro, carregando } = useAtualizar(() => api.get<Viagens>('/transportadora/viagens'), { agora: '', viagens: [] as Viagem[] })

const soPendentes = ref(false)
const ms = (d: string | null) => (d ? +new Date(d) : NaN)
const comCota = computed(() =>
  dados.value.viagens
    .filter((v) => v.janelaInicio && v.janelaFim && (!soPendentes.value || v.status !== 'concluido'))
    .sort((a, b) => ms(a.janelaInicio) - ms(b.janelaInicio) || ms(a.saidaSugerida) - ms(b.saidaSugerida)),
)
const semCota = computed(() => dados.value.viagens.filter((v) => !v.janelaInicio).length)

// Escala: das 06:00 (ou da primeira saída) até a última janela, de hora em hora
const escala = computed(() => {
  const vs = comCota.value
  if (!vs.length) return null
  const ini = Math.min(...vs.map((v) => ms(v.saidaReal ?? v.saidaSugerida) || ms(v.janelaInicio)))
  const fim = Math.max(...vs.map((v) => ms(v.janelaFim)))
  const h0 = new Date(ini)
  h0.setMinutes(0, 0, 0)
  const horas: number[] = []
  for (let t = +h0; t <= fim; t += 3_600_000) horas.push(t)
  const total = horas.length * 3_600_000
  return { ini: +h0, total, horas }
})
const pos = (t: number) => (escala.value ? `${((t - escala.value.ini) / escala.value.total) * 100}%` : '0%')
const larg = (a: number, b: number) => (escala.value ? `${Math.max(0.6, ((b - a) / escala.value.total) * 100)}%` : '0%')
const agoraPos = computed(() => {
  const t = ms(dados.value.agora)
  return escala.value && t >= escala.value.ini && t <= escala.value.ini + escala.value.total ? pos(t) : null
})
</script>

<template>
  <PaginaTransp titulo="Agenda" :sub="`Janelas no terminal e horários de saída de hoje${dados.agora ? ` · agora ${hora(dados.agora)}` : ''}`">
    <template #acoes>
      <label class="tp-checar"><input v-model="soPendentes" type="checkbox" /> Esconder concluídas</label>
    </template>

    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
    <p v-else-if="carregando" class="tp-nota">Carregando…</p>
    <p v-else-if="!comCota.length" class="tp-vazio">Nenhum caminhão com cota para mostrar.</p>

    <section v-if="escala && comCota.length" class="tp-cartao agenda" aria-label="Linha do tempo das viagens">
      <div class="legenda tp-nota">
        <span><i class="viagem" /> Da saída até a janela</span>
        <span><i class="janela" /> Janela no terminal</span>
        <span><i class="agora" /> Agora</span>
        <span v-if="semCota">· {{ semCota }} caminhões sem cota hoje ficam fora</span>
      </div>
      <div class="rolagem">
        <div class="grade">
          <div class="linha cabecalho">
            <span class="rotulo" />
            <div class="trilha">
              <span v-for="h in escala.horas" :key="h" class="hora" :style="{ left: pos(h) }">{{ hora(new Date(h)) }}</span>
            </div>
          </div>
          <div v-for="v in comCota" :key="v.id" class="linha">
            <span class="rotulo">
              <strong class="tp-mono">{{ v.placa }}</strong>
              <span class="tp-nota">{{ v.motoristaId ? v.motorista : 'Sem motorista' }}</span>
            </span>
            <div class="trilha" :title="`${v.placa}: sai ${hora(v.saidaReal ?? v.saidaSugerida)}, janela ${hora(v.janelaInicio)}–${hora(v.janelaFim)}`">
              <span v-for="h in escala.horas" :key="h" class="divisa" :style="{ left: pos(h) }" aria-hidden="true" />
              <span
                v-if="v.saidaReal || v.saidaSugerida"
                class="barra viagem"
                :style="{ left: pos(ms(v.saidaReal ?? v.saidaSugerida)), width: larg(ms(v.saidaReal ?? v.saidaSugerida), ms(v.janelaInicio)) }"
              />
              <span class="barra janela" :style="{ left: pos(ms(v.janelaInicio)), width: larg(ms(v.janelaInicio), ms(v.janelaFim)) }">
                {{ hora(v.janelaInicio) }}
              </span>
              <span v-if="agoraPos" class="marca-agora" :style="{ left: agoraPos }" aria-hidden="true" />
            </div>
            <SeloStatus :status="v.status" class="selo" />
          </div>
        </div>
      </div>
    </section>
  </PaginaTransp>
</template>

<style scoped>
.agenda {
  gap: 16px;
}
.legenda {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
}
.legenda span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.legenda i {
  display: inline-block;
  width: 18px;
  height: 8px;
  border-radius: 999px;
}
.legenda .viagem {
  background: var(--color-borda);
}
.legenda .janela {
  background: var(--color-tinta);
}
.legenda .agora {
  width: 2px;
  height: 14px;
  border-radius: 0;
  background: var(--color-tinta);
}
.rolagem {
  overflow-x: auto;
}
.grade {
  display: grid;
  gap: 2px;
  min-width: 760px;
}
.linha {
  display: grid;
  grid-template-columns: 150px 1fr 130px;
  align-items: center;
  gap: 12px;
  min-height: 44px;
  border-radius: 8px;
}
.linha:not(.cabecalho):hover {
  background: var(--color-fundo-2);
}
.rotulo {
  display: grid;
  padding-left: 6px;
  line-height: 1.25;
}
.rotulo .tp-nota {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.trilha {
  position: relative;
  height: 28px;
}
.cabecalho .trilha {
  height: 20px;
}
.hora {
  position: absolute;
  transform: translateX(-50%);
  color: var(--color-tinta-2);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.divisa {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 1px dashed var(--color-borda);
}
.barra {
  position: absolute;
  top: 6px;
  height: 16px;
  border-radius: 999px;
}
.barra.viagem {
  background: var(--color-borda);
}
.barra.janela {
  display: flex;
  align-items: center;
  padding: 0 8px;
  overflow: hidden;
  background: var(--color-tinta);
  color: #fff;
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
}
.marca-agora {
  position: absolute;
  top: -4px;
  bottom: -4px;
  border-left: 2px solid var(--color-tinta);
}
.selo {
  justify-self: start;
}
</style>
