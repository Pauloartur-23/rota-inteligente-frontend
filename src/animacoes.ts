import gsap from 'gsap'
import { nextTick, onBeforeUnmount, onMounted, ref, watch, type Directive, type Ref } from 'vue'

/**
 * Escala de um "palco" desenhado em px fixos (como os vídeos do Remotion) para a largura do elemento:
 * o palco tem `largura` px e é encolhido/esticado com CSS zoom (que, ao contrário de transform, também encolhe o espaço no layout).
 */
export function useEscala(alvo: Ref<HTMLElement | undefined>, largura: number) {
  const k = ref(1)
  let ro: ResizeObserver | undefined
  onMounted(() => {
    ro = new ResizeObserver(([e]) => (k.value = e.contentRect.width / largura))
    if (alvo.value) ro.observe(alvo.value)
  })
  onBeforeUnmount(() => ro?.disconnect())
  return k
}

/** `true` enquanto a media query bate (ex.: celular). */
export function useMedia(query: string) {
  const mq = window.matchMedia(query)
  const bate = ref(mq.matches)
  const mudou = (e: MediaQueryListEvent) => (bate.value = e.matches)
  onMounted(() => mq.addEventListener('change', mudou))
  onBeforeUnmount(() => mq.removeEventListener('change', mudou))
  return bate
}

/** Chama `cb` uma vez quando a fração `limite` do elemento entra na tela (vale também para pulos por âncora). */
export function aoAparecer(el: Element, cb: () => void, limite = 0.3) {
  const io = new IntersectionObserver(
    ([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      cb()
    },
    { threshold: limite },
  )
  io.observe(el)
  return () => io.disconnect()
}

/** Mola criticamente amortecida (sem quique), igual ao spring({ damping: 200 }) do Remotion. */
const W_MOLA = 8.6
const N_MOLA = 1 - (1 + W_MOLA) * Math.exp(-W_MOLA)
export const molaSuave = (p: number) => (1 - (1 + W_MOLA * p) * Math.exp(-W_MOLA * p)) / N_MOLA

/** Quem pediu menos movimento no sistema não recebe as animações. */
export const semMovimento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const limpezas = new WeakMap<HTMLElement, () => void>()

/**
 * v-mola: botão com física de mola. Sobe um pouco ao passar o mouse, afunda ao apertar
 * e volta com um quique ao soltar. `v-mola="ligado"` dá um "pop" quando o valor muda (chips de camada).
 */
export const vMola: Directive<HTMLElement, boolean | undefined> = {
  mounted(el) {
    if (semMovimento()) return
    const entrar = () => gsap.to(el, { y: -2, scale: 1.03, duration: 0.35, ease: 'power3.out', overwrite: 'auto' })
    const sair = () => gsap.to(el, { y: 0, scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.5)', overwrite: 'auto' })
    const apertar = () => gsap.to(el, { scale: 0.94, y: 0, duration: 0.12, ease: 'power2.out', overwrite: 'auto' })
    const soltar = () => gsap.to(el, { scale: 1.03, y: -2, duration: 0.6, ease: 'elastic.out(1.1, 0.4)', overwrite: 'auto' })
    el.addEventListener('pointerenter', entrar)
    el.addEventListener('pointerleave', sair)
    el.addEventListener('pointerdown', apertar)
    el.addEventListener('pointerup', soltar)
    limpezas.set(el, () => {
      el.removeEventListener('pointerenter', entrar)
      el.removeEventListener('pointerleave', sair)
      el.removeEventListener('pointerdown', apertar)
      el.removeEventListener('pointerup', soltar)
      gsap.killTweensOf(el)
    })
  },
  updated(el, { value, oldValue }) {
    if (value === oldValue || value === undefined || semMovimento()) return
    gsap.fromTo(el, { scale: 0.9 }, { scale: 1, duration: 0.55, ease: 'elastic.out(1.2, 0.45)', overwrite: 'auto' })
  },
  unmounted(el) {
    limpezas.get(el)?.()
  },
}

/** Entrada em cascata dos filhos de um elemento (usada ao abrir a página). */
export function entrarEmCascata(alvos: gsap.TweenTarget, de: gsap.TweenVars) {
  if (semMovimento()) return
  gsap.from(alvos, { opacity: 0, duration: 0.6, ease: 'power3.out', stagger: 0.05, clearProps: 'transform,opacity', ...de })
}

/**
 * Painel de perfis: os cards (`[data-anim="n"]`, com a etiqueta `[data-pilula="n"]`, n = ordem de entrada) já aparecem
 * prontos. Ao trocar de perfil: os atuais somem rápido, `atual` muda (o Vue desenha os novos) e os novos entram com uma
 * cortina de cima pra baixo. Devolve `atual`, o perfil que está desenhado (fica atrás do pedido enquanto os antigos saem).
 */
export function useRevelaPerfil<T>(moldura: Ref<HTMLElement | undefined>, pedido: () => T, aoTrocar?: () => void) {
  const atual = ref(pedido()) as Ref<T>
  let ctx: gsap.Context | undefined
  let vez = 0
  const todos = (sel: string) => Array.from(moldura.value?.querySelectorAll<HTMLElement>(sel) ?? [])

  // clip-path no formato que o navegador devolve (3 valores, em px/%): se as duas pontas não tiverem os mesmos
  // números o GSAP não interpola e a cortina vira um "pop" no último quadro.
  const FECHADA = 'inset(0px 0px 100% round 18px)'
  const ABERTA = 'inset(0px 0px 0% round 18px)'
  const esconder = () => {
    gsap.set(todos('[data-anim]'), { clipPath: FECHADA, y: 12, autoAlpha: 0 })
    gsap.set(todos('[data-pilula]'), { scale: 0.6, autoAlpha: 0 })
  }
  const revelar = (atraso: number) =>
    ctx?.add(() => {
      const tl = gsap.timeline({ delay: atraso })
      todos('[data-anim]').forEach((card) => {
        const n = Number(card.dataset.anim)
        const t = n * 0.2 // Remotion: 6 frames entre cards, cortina de 20 frames
        tl.set(card, { autoAlpha: 1 }, t)
        tl.to(card, { clipPath: ABERTA, y: 0, duration: 0.67, ease: 'expo.out' }, t)
        tl.to(todos(`[data-pilula="${n}"]`), { scale: 1, autoAlpha: 1, duration: 0.5, ease: 'back.out(2.2)' }, t + 0.33)
      })
    })

  onMounted(() => {
    if (!semMovimento() && moldura.value) ctx = gsap.context(() => {}, moldura.value)
  })

  watch(pedido, async (novo) => {
    if (novo === atual.value) return
    const minha = ++vez
    if (!semMovimento()) {
      await gsap.to(todos('[data-anim], [data-pilula]'), { autoAlpha: 0, y: -6, duration: 0.18, ease: 'power2.in', overwrite: true })
      if (minha !== vez) return // trocou de novo no meio: a troca mais nova continua
    }
    atual.value = novo
    await nextTick()
    aoTrocar?.()
    if (semMovimento()) return
    esconder()
    revelar(0.05)
  })

  onBeforeUnmount(() => ctx?.revert())
  return atual
}
