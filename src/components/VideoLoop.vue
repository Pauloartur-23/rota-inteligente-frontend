<script setup lang="ts">
// Vídeo do site (feito no Remotion, em public/videos/<nome>.mp4): mudo, em loop, toca só enquanto está na tela.
// Com loop=false toca uma vez e para no último quadro. Quem pediu menos movimento vê o vídeo parado
// (no primeiro quadro; sem loop, no último, que é a tela já completa).
// Decorativo por padrão (aria-hidden); passe `descricao` quando o vídeo carregar informação que o texto ao lado não tem.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { semMovimento } from '../animacoes'

const props = withDefaults(defineProps<{ nome: string; descricao?: string; ajuste?: 'cover' | 'contain'; loop?: boolean }>(), { ajuste: 'cover', loop: true })

const video = ref<HTMLVideoElement>()
let olho: IntersectionObserver | undefined
onMounted(() => {
  const v = video.value
  if (!v) return
  if (semMovimento()) {
    if (!props.loop) v.addEventListener('loadedmetadata', () => (v.currentTime = Math.max(0, v.duration - 0.05)), { once: true })
    return
  }
  olho = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { threshold: 0.15 })
  olho.observe(v)
})
onBeforeUnmount(() => olho?.disconnect())
</script>

<template>
  <video
    ref="video"
    :src="`/videos/${props.nome}.mp4`"
    muted
    :loop="props.loop"
    playsinline
    preload="metadata"
    disablepictureinpicture
    class="block size-full"
    :style="{ objectFit: props.ajuste }"
    :aria-hidden="props.descricao ? undefined : 'true'"
    :aria-label="props.descricao"
  />
</template>
