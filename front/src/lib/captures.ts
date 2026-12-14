/** Capturas que el jugador dejó en `public/capturas/`; son locales y no van al repositorio. */
export interface Captures { version: string; archivos: string[] }

const FILE = /^[\w-]+\.(png|jpe?g)$/i

export async function fetchCaptures(): Promise<Captures | null> {
  try {
    const response = await fetch('/capturas/index.json')
    const data = (await response.json()) as Partial<Captures>
    if (!response.ok || typeof data.version !== 'string' || !Array.isArray(data.archivos)) return null
    return { version: data.version, archivos: data.archivos.filter((f) => FILE.test(f)) }
  } catch {
    return null
  }
}
