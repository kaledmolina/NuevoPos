"use client"

import { MotionConfig } from "framer-motion"

/**
 * Desactiva las animaciones de transformación y de layout de Framer Motion
 * cuando el sistema operativo pide reducir el movimiento (prefers-reduced-motion).
 * Las transiciones de opacidad/color siguen permitidas, que es lo recomendado.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>
}
