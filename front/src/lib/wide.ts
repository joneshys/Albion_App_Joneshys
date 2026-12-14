/** En pantallas anchas los filtros arrancan abiertos; en móvil, plegados. */
export const isWide = () => globalThis.matchMedia?.('(min-width: 800px)').matches ?? true
