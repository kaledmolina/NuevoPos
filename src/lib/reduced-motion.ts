/** ¿El sistema operativo pide reducir el movimiento? */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
}

/**
 * Comportamiento para desplazamientos programáticos. Con movimiento reducido
 * devuelve "instant" y no "auto": `auto` heredaría el `scroll-behavior: smooth`
 * declarado en `html` y seguiría animando el salto.
 */
export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? "instant" : "smooth"
}
