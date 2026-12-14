import { mkdir, writeFile } from 'node:fs/promises'
import { toCatalog } from './catalog-transform.mjs'
import { toRecipes } from './recipes-transform.mjs'

const BASE = 'https://raw.githubusercontent.com/ao-data/ao-bin-dumps/master'
const target = new URL('../public/catalog.json', import.meta.url)

async function download(path) {
  const response = await fetch(`${BASE}/${path}`)
  if (!response.ok) throw new Error(`No se pudo descargar ${path}: HTTP ${response.status}`)
  return response.json()
}

// formatted/items.json trae los nombres; items.json, las categorías.
const [items, raw] = await Promise.all([download('formatted/items.json'), download('items.json')])
const catalog = toCatalog(items, raw)
if (!catalog.length) throw new Error('El catálogo quedó vacío: revisa el formato de la fuente')
await mkdir(new URL('.', target), { recursive: true })
await writeFile(target, JSON.stringify(catalog))
console.log(`Catálogo: ${catalog.length} ítems, ${catalog.filter((i) => i.cat).length} con categoría`)

const recipes = toRecipes(raw)
if (!Object.keys(recipes).length) throw new Error('No se encontraron recetas de refinado')
await writeFile(new URL('recipes.json', target), JSON.stringify(recipes))
console.log(`Recetas de refinado: ${Object.keys(recipes).length}`)
