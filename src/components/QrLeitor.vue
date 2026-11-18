<script setup lang="ts">
// Leitor do QR do motorista. Leitor de mão (USB/Bluetooth) funciona como teclado: digita o código no campo e dá Enter.
// A câmera é a alternativa (computador ou celular), decodificada com jsQR em qualquer navegador.
import jsQR from 'jsqr'
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps<{ ocupado?: boolean }>()
const emit = defineEmits<{ codigo: [string] }>()

const campo = ref<HTMLInputElement>()
const texto = ref('')
const video = ref<HTMLVideoElement>()
const cameraAberta = ref(false)
const erroCamera = ref<string | null>(null)
let stream: MediaStream | null = null
let quadro = 0

function enviar(codigo: string) {
  const c = codigo.trim().toUpperCase()
  if (!c || props.ocupado) return
  emit('codigo', c)
  texto.value = ''
  campo.value?.focus() // pronto para o próximo caminhão
}

function fecharCamera() {
  cancelAnimationFrame(quadro)
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
  cameraAberta.value = false
}

async function abrirCamera() {
  erroCamera.value = null
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
  } catch (e) {
    const nome = (e as DOMException).name
    erroCamera.value =
      nome === 'NotAllowedError' ? 'Sem permissão para usar a câmera.' : nome === 'NotFoundError' ? 'Nenhuma câmera encontrada.' : 'Não foi possível abrir a câmera.'
    return
  }
  cameraAberta.value = true
  await nextTick()
  const v = video.value!
  v.srcObject = stream
  await v.play()
  const tela = document.createElement('canvas')
  const ctx = tela.getContext('2d', { willReadFrequently: true })!
  const ler = () => {
    if (v.readyState === v.HAVE_ENOUGH_DATA) {
      tela.width = v.videoWidth
      tela.height = v.videoHeight
      ctx.drawImage(v, 0, 0)
      const qr = jsQR(ctx.getImageData(0, 0, tela.width, tela.height).data, tela.width, tela.height, { inversionAttempts: 'dontInvert' })
      if (qr?.data) {
        fecharCamera()
        enviar(qr.data)
        return
      }
    }
    quadro = requestAnimationFrame(ler)
  }
  quadro = requestAnimationFrame(ler)
}

onMounted(() => campo.value?.focus())
onBeforeUnmount(fecharCamera)
</script>

<template>
  <div class="flex flex-col gap-3">
    <form class="flex flex-wrap gap-2" @submit.prevent="enviar(texto)">
      <label class="sr-only" for="codigo-motorista">Código do motorista</label>
      <input
        id="codigo-motorista"
        ref="campo"
        v-model="texto"
        class="campo h-12 min-w-0 basis-full bg-fundo font-mono text-[18px] tracking-[0.2em] uppercase"
        placeholder="Código do QR"
        maxlength="6"
        autocomplete="off"
        spellcheck="false"
      />
      <button type="submit" class="botao h-12 flex-1" :disabled="ocupado || texto.trim().length !== 6">Registrar entrada</button>
      <button type="button" class="botao-2 h-12 flex-1 bg-fundo" @click="cameraAberta ? fecharCamera() : abrirCamera()">
        {{ cameraAberta ? 'Fechar câmera' : 'Ler com a câmera' }}
      </button>
    </form>
    <p v-if="erroCamera" role="alert" class="text-[14px] text-perigo">{{ erroCamera }}</p>
    <div v-if="cameraAberta" class="relative overflow-hidden rounded-xl bg-tinta">
      <video ref="video" class="mx-auto max-h-[320px] w-full object-contain" muted playsinline />
      <p class="absolute inset-x-0 bottom-0 bg-tinta/60 py-2 text-center text-[13px] text-white">Aponte para o QR do motorista</p>
    </div>
  </div>
</template>
