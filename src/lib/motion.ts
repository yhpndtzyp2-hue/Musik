/** Sanftes Scrollen, außer auf dem iPhone ist „Bewegung reduzieren“ eingeschaltet. */
export function scrollBehavior(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
}
