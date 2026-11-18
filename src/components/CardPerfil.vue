<script setup lang="ts">
// Card branco de um painel de perfil. O desenho é placeholder por tipo (mapa, lista, QR...); o texto vem de `card.titulo`.
// Usado no painel do desktop e na galeria do celular.
import type { CardPainel } from '../conteudo'

defineProps<{ card: CardPainel }>()

const STATUS = [
  { nome: 'A caminho', cor: '#ff6937' },
  { nome: 'No pátio', cor: '#ffc043' },
  { nome: 'Descarregando', cor: '#05944f' },
  { nome: 'Atrasado', cor: '#e11900' },
]
</script>

<template>
  <div class="card-perfil">
    <!-- Hora: o título é o destaque -->
    <div v-if="card.tipo === 'hora' || card.tipo === 'numero'" class="flex h-full flex-col justify-center gap-3">
      <p class="text-center text-[26px] leading-tight font-bold">{{ card.titulo }}</p>
      <span class="barra mx-auto w-[70%]" />
      <span class="barra mx-auto w-[45%]" />
    </div>

    <template v-else>
      <p class="titulo">{{ card.titulo }}</p>

      <!-- Mapa com a rota -->
      <div v-if="card.tipo === 'mapa'" class="mapa relative mt-3 flex-1"><span class="rota" /><span class="pino" /></div>

      <!-- QR da guarita -->
      <div v-else-if="card.tipo === 'qr'" class="mt-3 grid flex-1 place-items-center">
        <span class="qr" />
      </div>

      <!-- Alerta (chuva, novo horário) -->
      <div v-else-if="card.tipo === 'alerta'" class="mt-3 flex flex-1 flex-col items-center justify-center gap-3">
        <span class="grid size-12 place-items-center rounded-full bg-[#fff3d6] text-[22px]">!</span>
        <span class="barra w-[75%]" />
        <span class="barra w-1/2" />
      </div>

      <!-- Lista com horários -->
      <div v-else-if="card.tipo === 'lista'" class="mt-3 flex flex-col gap-2">
        <div v-for="t in ['08h–09h', '09h–10h', '10h–11h']" :key="t" class="linha">
          <div class="flex flex-1 flex-col gap-1.5">
            <span class="barra w-[80%]" />
            <span class="barra w-1/2 !h-[5px]" />
          </div>
          <span class="rounded-md bg-[#f3f4f6] px-2 py-1 text-[12px] font-medium">{{ t }}</span>
        </div>
      </div>

      <!-- Rosca -->
      <svg v-else-if="card.tipo === 'donut'" class="mt-3 min-h-0 w-full flex-1" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="36" fill="none" stroke="#276ef1" stroke-width="16" />
        <circle cx="50" cy="50" r="36" fill="none" stroke="#05944f" stroke-width="16" :stroke-dasharray="`${2 * Math.PI * 36 * 0.28} 999`" transform="rotate(-90 50 50)" />
      </svg>

      <!-- Barras de progresso -->
      <div v-else-if="card.tipo === 'barras'" class="mt-3 flex flex-1 flex-col justify-center gap-3">
        <div v-for="p in [72, 48, 30]" :key="p" class="flex flex-col gap-1.5">
          <span class="barra w-[40%] !h-[5px]" />
          <span class="trilho"><span :style="{ width: `${p}%` }" /></span>
        </div>
      </div>

      <!-- Chave liga/desliga -->
      <div v-else-if="card.tipo === 'chave'" class="mt-3 flex flex-1 flex-col justify-center gap-4">
        <div class="flex items-center justify-between">
          <span class="barra w-[55%]" />
          <span class="chave"><span /></span>
        </div>
        <span class="barra w-[70%]" />
        <span class="barra w-[40%]" />
      </div>

      <!-- Status da frota (cores do DESIGN.md) -->
      <div v-else-if="card.tipo === 'status'" class="mt-3 flex flex-1 flex-col justify-center gap-3">
        <div v-for="s in STATUS" :key="s.nome" class="flex items-center gap-2.5">
          <span class="size-2.5 shrink-0 rounded-full" :style="{ background: s.cor }" />
          <span class="text-[13px] font-medium">{{ s.nome }}</span>
          <span class="barra ml-auto w-[30%]" />
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.card-perfil {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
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
.barra {
  display: block;
  height: 7px;
  border-radius: 7px;
  background: #e5e7eb;
}
.linha {
  display: flex;
  align-items: center;
  gap: 10px;
  border: 1px solid #eceef1;
  border-radius: 9px;
  padding: 8px 10px;
}
.mapa {
  overflow: hidden;
  border-radius: 12px;
  background: linear-gradient(135deg, #eceff4 0%, #eceff4 55%, #a8d3f7 55%);
}
.rota {
  position: absolute;
  left: 45%;
  top: -20px;
  width: 13px;
  height: 130%;
  border-radius: 7px;
  background: #276ef1;
  opacity: 0.85;
  transform: rotate(18deg);
}
.pino {
  position: absolute;
  left: 52%;
  top: 40%;
  width: 22px;
  height: 22px;
  border: 4px solid #fff;
  border-radius: 50%;
  background: #ff6937;
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.25);
}
.qr {
  display: block;
  width: min(130px, 80%);
  aspect-ratio: 1;
  border-radius: 6px;
  background: repeating-conic-gradient(#111 0 25%, #fff 0 50%) 0 0 / 16px 16px;
}
.trilho {
  display: block;
  height: 10px;
  overflow: hidden;
  border-radius: 10px;
  background: #eeeeee;
}
.trilho span {
  display: block;
  height: 100%;
  border-radius: 10px;
  background: #05944f;
}
.chave {
  position: relative;
  display: block;
  width: 46px;
  height: 26px;
  border-radius: 13px;
  background: #111;
}
.chave span {
  position: absolute;
  top: 3px;
  right: 3px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #fff;
}
</style>
