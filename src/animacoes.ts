import gsap from 'gsap'
import type { Directive } from 'vue'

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
