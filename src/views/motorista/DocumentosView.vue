<script setup lang="ts">
import { computed } from 'vue'
import { api, type DadosMembro } from '../../api'
import PaginaTransp from '../transportadora/PaginaTransp.vue'
import { useAtualizar } from '../transportadora/atualizar'
import { cpfFormatado, vencimento } from '../transportadora/vencimento'

// Documentos do motorista e quando vencem: CNH, exame toxicológico (C, D e E) e MOPP.
const { dados, erro } = useAtualizar(
  () => api.get<{ eu: { nome: string; dados: DadosMembro; transportadora: { nome: string; telefone: string } | null } } | null>('/motorista/viagem'),
  null,
)
const d = computed(() => dados.value?.eu.dados ?? null)
const docs = computed(() => {
  const x = d.value
  if (!x) return []
  return [
    { nome: 'CNH', detalhe: `Nº ${x.cnh ?? '—'} · categoria ${x.cnhCategoria ?? '—'}${x.ear ? ' · EAR' : ''}`, v: vencimento(x.cnhValidade), obrigatorio: true },
    { nome: 'Exame toxicológico', detalhe: 'Obrigatório para as categorias C, D e E, a cada 2 anos e 6 meses', v: vencimento(x.toxicologicoValidade), obrigatorio: true },
    { nome: 'MOPP', detalhe: x.mopp ? 'Curso para transporte de produtos perigosos' : 'Não informado (só é exigido para cargas perigosas)', v: x.mopp ? vencimento(x.moppValidade) : null, obrigatorio: !!x.mopp },
  ]
})
const ESTADO = { ok: 'Em dia', vence: 'Vence logo', vencido: 'Vencido' } as const
</script>

<template>
  <PaginaTransp titulo="Documentos" sub="Fique de olho nos vencimentos: com documento vencido o terminal pode barrar a entrada">
    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
    <ul v-if="d" class="docs">
      <li v-for="doc in docs" :key="doc.nome" class="tp-cartao" :class="doc.v?.estado">
        <div class="cabeca">
          <h2>{{ doc.nome }}</h2>
          <span v-if="doc.v" class="tp-selo" :class="doc.v.estado === 'ok' ? 'concluido' : 'alerta'">{{ ESTADO[doc.v.estado] }}</span>
          <span v-else-if="doc.obrigatorio" class="tp-selo alerta">Sem validade informada</span>
        </div>
        <p class="tp-nota">{{ doc.detalhe }}</p>
        <template v-if="doc.v">
          <p class="validade"><span class="tp-nota">Válido até</span> <strong class="tp-num">{{ doc.v.data }}</strong></p>
          <p class="tp-nota">{{ doc.v.dias < 0 ? `Venceu há ${-doc.v.dias} dias.` : `Faltam ${doc.v.dias} dias.` }}</p>
        </template>
      </li>
    </ul>
    <section v-if="d" class="tp-cartao" aria-labelledby="t-id">
      <h2 id="t-id">Identificação</h2>
      <dl class="tp-dados">
        <div><dt>CPF</dt><dd class="tp-num">{{ cpfFormatado(d.cpf) }}</dd></div>
        <div><dt>Nascimento</dt><dd class="tp-num">{{ vencimento(d.nascimento)?.data ?? '—' }}</dd></div>
      </dl>
      <p class="tp-nota">Para corrigir ou atualizar uma validade, fale com {{ dados?.eu.transportadora?.nome ?? 'a transportadora' }}<template v-if="dados?.eu.transportadora?.telefone"> ({{ dados.eu.transportadora.telefone }})</template>.</p>
    </section>
  </PaginaTransp>
</template>

<style scoped>
.docs {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.docs .vencido {
  border-color: var(--color-tinta);
  border-width: 2px;
}
.cabeca {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.cabeca h2 {
  margin: 0;
  font-size: 18px;
}
.docs p {
  margin: 0;
}
.validade strong {
  font-size: 22px;
}
</style>
