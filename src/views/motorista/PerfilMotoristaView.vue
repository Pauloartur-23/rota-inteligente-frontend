<script setup lang="ts">
import { computed } from 'vue'
import { api } from '../../api'
import PaginaTransp from '../transportadora/PaginaTransp.vue'
import { useAtualizar } from '../transportadora/atualizar'

// Perfil do motorista: dados que a transportadora cadastrou (para corrigir, fale com ela).
type Resposta = {
  eu: { nome: string; email: string; dados: { cnh?: string; cnhValidade?: string; telefone?: string }; transportadora: { nome: string; telefone: string; email: string } | null }
}
const { dados, erro } = useAtualizar(() => api.get<Resposta | null>('/motorista/viagem'), null)
const eu = computed(() => dados.value?.eu ?? null)
const validade = computed(() => {
  const v = eu.value?.dados.cnhValidade
  if (!v) return null
  const dias = Math.ceil((+new Date(v + 'T23:59:59') - Date.now()) / 86_400_000)
  return { data: new Date(v + 'T12:00:00').toLocaleDateString('pt-BR'), aviso: dias < 0 ? 'vencida' : dias <= 30 ? `vence em ${dias} dias` : '' }
})
</script>

<template>
  <PaginaTransp titulo="Perfil" sub="Seus dados cadastrados pela transportadora">
    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
    <p v-if="validade?.aviso" role="alert" class="tp-erro">Sua CNH está {{ validade.aviso }}. Fale com a transportadora.</p>
    <div v-if="eu" class="tp-grade g2">
      <section class="tp-cartao" aria-labelledby="t-eu">
        <h2 id="t-eu">Motorista</h2>
        <dl class="tp-dados">
          <div><dt>Nome</dt><dd>{{ eu.nome }}</dd></div>
          <div><dt>Email (login)</dt><dd>{{ eu.email }}</dd></div>
          <div><dt>Telefone</dt><dd>{{ eu.dados.telefone || '—' }}</dd></div>
          <div><dt>CNH</dt><dd class="tp-num">{{ eu.dados.cnh ?? '—' }}</dd></div>
          <div><dt>Validade da CNH</dt><dd class="tp-num">{{ validade?.data ?? 'Não informada' }}</dd></div>
        </dl>
      </section>
      <section v-if="eu.transportadora" class="tp-cartao" aria-labelledby="t-transp">
        <h2 id="t-transp">Transportadora</h2>
        <dl class="tp-dados">
          <div><dt>Empresa</dt><dd>{{ eu.transportadora.nome }}</dd></div>
          <div><dt>Email</dt><dd>{{ eu.transportadora.email }}</dd></div>
          <div><dt>Telefone</dt><dd>{{ eu.transportadora.telefone || '—' }}</dd></div>
        </dl>
        <p class="tp-nota">Algum dado errado? Fale com a transportadora. Para trocar a senha, use Configurações no menu da conta.</p>
      </section>
    </div>
  </PaginaTransp>
</template>
