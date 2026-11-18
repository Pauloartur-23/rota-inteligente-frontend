<script setup lang="ts">
import QRCode from 'qrcode'
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { api, type StatusCaminhao } from '../../api'
import { hora, minutos } from '../../status'
import PaginaTransp from '../transportadora/PaginaTransp.vue'
import RotaMini from '../transportadora/RotaMini.vue'
import SeloStatus from '../transportadora/SeloStatus.vue'
import { useAtualizar } from '../transportadora/atualizar'

// Tela do motorista (pensada para o celular): a hora de sair, o código da guarita, a rota e os avisos.
export type Fila = { posicao: number; total: number; naFrente: number; naTriagem: number | null; esperandoNaTriagem: number }
type Viagem = {
  id: number
  placa: string
  pedidoCodigo: string | null
  fila: Fila | null
  status: StatusCaminhao
  statusDesde: string | null
  origem: string
  cliente: string
  terminal: { nome: string; status: string; motivoPausa: string | null; pausaAte: string | null }
  navio: { nome: string; tipoOperacao: string; produto: string } | null
  toneladas: number
  janelaInicio: string | null
  janelaFim: string | null
  saidaSugerida: string | null
  codigoAcesso: string | null
  saidaReal: string | null
  chegadaPatio: string | null
  chegadaPrevista: string | null
  distanciaKm: number | null
  tempoComTransitoMin: number | null
  atrasoTransitoMin: number | null
  progresso: number
  rota: { polyline: [number, number][]; trechos: { i0: number; i1: number; cor: string }[]; posicao: [number, number] } | null
}
type Resposta = {
  agora: string
  eu: { nome: string; transportadora: { nome: string; telefone: string; email: string } | null }
  viagem: Viagem | null
  avisos: { id: number; hora: string; tipo: string; descricao: string }[]
}
const { dados, erro, carregando } = useAtualizar(() => api.get<Resposta | null>('/motorista/viagem'), null)
const v = computed(() => dados.value?.viagem ?? null)

// O que fazer agora, numa frase grande
const agora = computed(() => {
  const x = v.value
  if (!x) return null
  switch (x.status) {
    case 'na_fila_empresa':
      return { titulo: 'Aguarde na empresa', texto: 'Ainda não há janela no terminal para o seu caminhão hoje.' }
    case 'liberado':
      if (x.saidaSugerida && dados.value && x.saidaSugerida <= dados.value.agora)
        return { titulo: 'Saia agora', texto: `O horário sugerido era ${hora(x.saidaSugerida)}. A janela no terminal é das ${hora(x.janelaInicio)} às ${hora(x.janelaFim)}.` }
      return { titulo: `Saia às ${hora(x.saidaSugerida)}`, texto: `Assim você chega ao terminal na janela das ${hora(x.janelaInicio)} às ${hora(x.janelaFim)}.` }
    case 'a_caminho':
      return { titulo: `Chegada prevista ${hora(x.chegadaPrevista)}`, texto: `Você já fez ${Math.round(x.progresso * 100)}% do caminho. Siga para o pátio de triagem.` }
    case 'atrasado':
      return { titulo: 'Você está atrasado', texto: `A janela vai até ${hora(x.janelaFim)}. Siga para o pátio de triagem e avise a transportadora.` }
    case 'no_patio':
      return { titulo: 'Aguarde no pátio', texto: 'Você será chamado para o terminal. Fique atento aos avisos.' }
    case 'chamado':
      return { titulo: 'Siga para o terminal', texto: `Você foi chamado: vá para ${x.terminal.nome} e mostre o código na guarita.` }
    case 'descarregando':
      return { titulo: 'Descarregando', texto: `Operação em andamento desde ${hora(x.statusDesde)}.` }
    case 'concluido':
      return { titulo: 'Viagem concluída', texto: `Terminou às ${hora(x.statusDesde)}. Bom descanso!` }
    case 'perdeu_vaga':
      return { titulo: 'Você perdeu a janela', texto: 'Fale com a transportadora para receber uma nova janela.' }
  }
  return null
})

// Lugar na fila e o que fazer com isso
const fila = computed(() => {
  const x = v.value
  const f = x?.fila
  if (!x || !f) return null
  const agoraMs = +new Date(dados.value?.agora ?? Date.now())
  const saida = x.saidaSugerida ? +new Date(x.saidaSugerida) : null
  if (f.naTriagem) return { numero: f.naTriagem, de: f.esperandoNaTriagem, onde: 'na fila da triagem', orientacao: f.naTriagem === 1 ? 'Você é o próximo a ser chamado.' : `Aguarde: ${f.naTriagem - 1} caminhões vão antes de você.`, acao: 'aguarde' }
  if (x.status === 'chamado') return { numero: f.posicao, de: f.total, onde: 'na fila do terminal', orientacao: 'Você foi chamado: siga para o terminal.', acao: 'va' }
  if (x.status === 'liberado' && saida) {
    const min = Math.round((saida - agoraMs) / 60_000)
    return min > 15
      ? { numero: f.posicao, de: f.total, onde: 'na fila do terminal', orientacao: `Pode esperar onde está: saia às ${hora(x.saidaSugerida)} (daqui a ${minutos(min)}).`, acao: 'espere' }
      : { numero: f.posicao, de: f.total, onde: 'na fila do terminal', orientacao: min > 0 ? `Prepare-se: saia em ${min} min.` : 'Está na hora: saia agora.', acao: 'va' }
  }
  return { numero: f.posicao, de: f.total, onde: 'na fila do terminal', orientacao: `${f.naFrente} caminhões descarregam antes de você.`, acao: 'siga' }
})

// QR code do código da guarita
const qr = ref('')
watch(
  () => v.value?.codigoAcesso,
  async (codigo) => {
    qr.value = codigo ? await QRCode.toDataURL(codigo, { margin: 1, width: 240, color: { dark: '#000000', light: '#ffffff' } }) : ''
  },
  { immediate: true },
)

const etapas = computed(() => {
  const x = v.value
  if (!x) return []
  return [
    { rotulo: 'Saída sugerida', hora: x.saidaSugerida, feito: !!x.saidaReal },
    { rotulo: 'Saiu', hora: x.saidaReal, feito: !!x.saidaReal },
    { rotulo: 'Chegou ao pátio', hora: x.chegadaPatio, feito: !!x.chegadaPatio },
    { rotulo: 'Concluiu a descarga', hora: x.status === 'concluido' ? x.statusDesde : null, feito: x.status === 'concluido' },
  ]
})
</script>

<template>
  <PaginaTransp :titulo="`Olá, ${dados?.eu.nome.split(' ')[0] ?? ''}`" :sub="dados?.agora ? `Relógio da operação ${hora(dados.agora)} · atualiza a cada 30 segundos` : ''">
    <p v-if="erro" role="alert" class="tp-erro">{{ erro }}</p>
    <p v-else-if="carregando" class="tp-nota">Carregando…</p>

    <div v-else-if="!v" class="tp-vazio">
      <p><strong>Nenhuma viagem para você hoje.</strong></p>
      <p>Quando {{ dados?.eu.transportadora?.nome ?? 'a transportadora' }} te escalar, a viagem aparece aqui.</p>
      <p v-if="dados?.eu.transportadora?.telefone" class="tp-nota">Contato: {{ dados.eu.transportadora.telefone }}</p>
    </div>

    <template v-else>
      <p v-if="v.terminal.status === 'pausado'" role="alert" class="tp-erro">
        {{ v.terminal.nome }} está pausado<span v-if="v.terminal.motivoPausa">: {{ v.terminal.motivoPausa }}</span>.
        <span v-if="v.terminal.pausaAte">Previsão de retomada às {{ hora(v.terminal.pausaAte) }}.</span>
      </p>

      <section v-if="fila" class="fila" aria-live="polite" aria-labelledby="t-fila">
        <div class="lugar">
          <span class="num tp-num">{{ fila.numero }}º</span>
          <span id="t-fila" class="de">{{ fila.onde }}<br />de {{ fila.de }} caminhões</span>
        </div>
        <p class="orientacao" :class="fila.acao">{{ fila.orientacao }}</p>
      </section>

      <section v-if="agora" class="hero" aria-live="polite">
        <SeloStatus :status="v.status" class="selo" />
        <h2>{{ agora.titulo }}</h2>
        <p>{{ agora.texto }}</p>
        <dl class="mini">
          <div><dt>Caminhão</dt><dd class="tp-mono">{{ v.placa }}</dd></div>
          <div><dt>Janela</dt><dd class="tp-num">{{ v.janelaInicio ? `${hora(v.janelaInicio)}–${hora(v.janelaFim)}` : '—' }}</dd></div>
          <div><dt>Carga</dt><dd class="tp-num">{{ v.toneladas }} t</dd></div>
        </dl>
      </section>

      <div class="tp-grade g2">
        <section class="tp-cartao guarita" aria-labelledby="t-guarita">
          <h2 id="t-guarita">Seu código da guarita</h2>
          <template v-if="v.codigoAcesso">
            <img :src="qr" :alt="`QR code do código ${v.codigoAcesso}`" width="200" height="200" />
            <p class="codigo tp-mono">{{ v.codigoAcesso }}</p>
            <dl class="dono">
              <div><dt>Motorista</dt><dd>{{ dados?.eu.nome }}</dd></div>
              <div><dt>Caminhão</dt><dd class="tp-mono">{{ v.placa }}</dd></div>
              <div v-if="v.pedidoCodigo"><dt>Pedido</dt><dd class="tp-mono">{{ v.pedidoCodigo }}</dd></div>
            </dl>
            <p class="tp-nota">Mostre na triagem e na entrada do terminal. Este código é só seu e só desta viagem: na leitura aparecem o seu nome e a placa. Na próxima viagem ele muda.</p>
          </template>
          <p v-else class="tp-nota">Sem código: o caminhão ainda não tem cota válida hoje.</p>
        </section>

        <section class="tp-cartao" aria-labelledby="t-rota">
          <div class="cabeca">
            <h2 id="t-rota">Rota</h2>
            <RouterLink v-if="v.rota" to="/motorista/rota" class="tp-botao peq">Abrir no mapa</RouterLink>
          </div>
          <RotaMini v-if="v.rota" :polyline="v.rota.polyline" :trechos="v.rota.trechos" :posicao="v.rota.posicao" />
          <p v-else class="tp-nota">A rota ainda não foi calculada.</p>
          <p class="tp-nota">
            {{ v.origem }} → pátio de triagem<span v-if="v.distanciaKm"> · {{ Math.round(v.distanciaKm) }} km</span>
            <span v-if="v.tempoComTransitoMin"> · {{ minutos(v.tempoComTransitoMin) }}</span>
            <span v-if="v.atrasoTransitoMin"> · {{ minutos(v.atrasoTransitoMin) }} de atraso por trânsito</span>
          </p>
        </section>
      </div>

      <div class="tp-grade g2">
        <section class="tp-cartao" aria-labelledby="t-etapas">
          <h2 id="t-etapas">Etapas</h2>
          <ol class="linha-tempo">
            <li v-for="e in etapas" :key="e.rotulo" :class="{ feito: e.feito }">
              <strong class="tp-num">{{ hora(e.hora) }}</strong> {{ e.rotulo }}
            </li>
          </ol>
          <dl class="tp-dados">
            <div><dt>Cliente</dt><dd>{{ v.cliente }}</dd></div>
            <div><dt>Navio</dt><dd>{{ v.navio ? `${v.navio.nome} · ${v.navio.tipoOperacao === 'exportacao' ? 'exportação' : 'importação'} de ${v.navio.produto.toLowerCase()}` : '—' }}</dd></div>
            <div><dt>Terminal</dt><dd>{{ v.terminal.nome }}</dd></div>
          </dl>
        </section>

        <section class="tp-cartao" aria-labelledby="t-avisos">
          <h2 id="t-avisos">Avisos da viagem</h2>
          <p class="tp-nota">O que mudou na sua viagem hoje: terminal pausado ou de volta, horário de saída recalculado, vaga perdida e os avisos de estrada que você marcou na Rota. Quando aparecer um aviso, confira o horário acima antes de sair.</p>
          <p v-if="!dados?.avisos.length" class="tp-nota"><strong>Nenhum aviso até agora.</strong></p>
          <ul v-else class="tp-lista">
            <li v-for="a in dados.avisos" :key="a.id"><strong class="tp-num">{{ hora(a.hora) }}</strong> {{ a.descricao }}</li>
          </ul>
          <p v-if="dados?.eu.transportadora" class="tp-nota">Dúvidas: {{ dados.eu.transportadora.nome }}<span v-if="dados.eu.transportadora.telefone"> · {{ dados.eu.transportadora.telefone }}</span></p>
        </section>
      </div>
    </template>
  </PaginaTransp>
</template>

<style scoped>
.fila {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 12px 20px;
  padding: 20px 24px;
  border: 2px solid var(--color-tinta);
  border-radius: 16px;
  background: var(--color-fundo);
}
.lugar {
  display: flex;
  align-items: center;
  gap: 12px;
}
.lugar .num {
  font-size: 56px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: -0.03em;
}
.lugar .de {
  color: var(--color-tinta-2);
  font-size: 14px;
  line-height: 1.3;
}
.orientacao {
  margin: 0;
  padding: 12px 16px;
  border-radius: 12px;
  background: var(--color-fundo-2);
  font-size: 16px;
  font-weight: 600;
}
.orientacao.va {
  background: var(--color-tinta);
  color: #fff;
}
@media (max-width: 560px) {
  .fila {
    grid-template-columns: 1fr;
  }
}
.dono {
  display: grid;
  gap: 4px;
  width: 100%;
  margin: 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--color-fundo-2);
  text-align: left;
}
.dono div {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
.dono dt {
  color: var(--color-tinta-2);
}
.dono dd {
  margin: 0;
  font-weight: 600;
}
.cabeca {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.cabeca h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}
.hero {
  display: grid;
  gap: 8px;
  padding: 24px;
  border-radius: 16px;
  background: linear-gradient(180deg, #1f1f1f 0%, #000 100%);
  color: #fff;
}
.hero h2 {
  margin: 4px 0 0;
  font-size: 34px;
  font-weight: 700;
  letter-spacing: -0.01em;
  line-height: 1.1;
}
.hero p {
  margin: 0;
  color: #d6d6d6;
  font-size: 15px;
}
.hero .selo {
  justify-self: start;
}
.mini {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 12px 0 0;
  padding-top: 16px;
  border-top: 1px solid rgb(255 255 255 / 0.15);
}
.mini dt {
  color: #a8a8a8;
  font-size: 12px;
}
.mini dd {
  margin: 2px 0 0;
  font-size: 16px;
  font-weight: 700;
}
.guarita {
  justify-items: center;
  text-align: center;
}
.guarita h2 {
  justify-self: start;
}
.guarita img {
  width: 200px;
  height: 200px;
  image-rendering: pixelated;
}
.codigo {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  letter-spacing: 0.15em;
}
.linha-tempo {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.linha-tempo li {
  position: relative;
  padding-left: 22px;
  color: var(--color-tinta-3);
}
.linha-tempo li::before {
  content: '';
  position: absolute;
  top: 5px;
  left: 0;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1.5px var(--color-tinta-3);
}
.linha-tempo li.feito {
  color: var(--color-tinta);
}
.linha-tempo li.feito::before {
  background: var(--color-tinta);
  box-shadow: none;
}
</style>
