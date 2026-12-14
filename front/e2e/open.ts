import type { Page } from '@playwright/test'

/** Las vistas vienen plegadas: abre todo antes de comprobar el detalle. */
export const openAll = (page: Page) => page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)))
