import type { TargetAndTransition, Transition } from "framer-motion"

export type EntranceProps = {
  initial: TargetAndTransition | false
  animate?: TargetAndTransition
  transition?: Transition
  exit?: TargetAndTransition
}

/**
 * Props de entrada de Framer Motion. Con movimiento reducido devuelve solo
 * `initial: false`: el nodo se pinta directo en su estado final (el de sus
 * clases de Tailwind) y ninguna entrada puede dejarlo a media opacidad.
 *
 * `from` es el estado inicial, `to` el final; `transition` y `exit` solo
 * aplican cuando hay animación.
 */
export function enter(
  reduceMotion: boolean,
  from: TargetAndTransition,
  to: TargetAndTransition,
  transition?: Transition,
  exit?: TargetAndTransition
): EntranceProps {
  if (reduceMotion) return { initial: false }
  return { initial: from, animate: to, transition, exit }
}
