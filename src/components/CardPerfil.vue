<script setup lang="ts">
// Card branco de um painel de perfil: título (texto de verdade) e, embaixo, o vídeo do card
// (public/videos/<perfil>-<slot>.mp4, feito no Remotion: rota-inteligente-video/src/Site.tsx).
import type { CardPainel } from '../conteudo'
import VideoLoop from './VideoLoop.vue'

defineProps<{ card: CardPainel; video: string }>()
</script>

<template>
  <div class="card-perfil">
    <p class="titulo">{{ card.titulo }}</p>
    <div class="min-h-0 flex-1">
      <!-- mapa preenche o card (pode cortar as bordas); os outros aparecem inteiros para não cortar texto -->
      <VideoLoop :nome="video" :ajuste="card.tipo === 'mapa' ? 'cover' : 'contain'" :loop="false" />
    </div>
  </div>
</template>

<style scoped>
.card-perfil {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow: hidden;
  border-radius: 18px;
  background: #fff;
  padding: 16px;
  color: #111;
}
.titulo {
  font-size: 17px;
  font-weight: 700;
  line-height: 1.2;
}
</style>
