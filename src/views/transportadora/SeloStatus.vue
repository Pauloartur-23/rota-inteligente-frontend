<script setup lang="ts">
import { computed } from 'vue'
import type { StatusCaminhao } from '../../api'
import { ETAPAS, STATUS } from '../../status'

// Status do caminhão em preto e branco: a forma do ponto diz a etapa e o alerta fica invertido.
const props = defineProps<{ status: StatusCaminhao }>()
const classe = computed(() => {
  if (props.status === 'atrasado' || props.status === 'perdeu_vaga') return 'alerta'
  return ETAPAS.find((e) => (e.status as readonly string[]).includes(props.status))?.id ?? ''
})
</script>

<template>
  <span class="tp-selo" :class="classe">{{ STATUS[status].rotulo }}</span>
</template>
