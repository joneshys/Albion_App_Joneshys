import { rmSync } from 'node:fs'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// Las capturas y el inventario son del jugador: se usan en local y no se publican.
const privado = {
  name: 'forja-privado',
  apply: 'build' as const,
  closeBundle() {
    for (const file of ['capturas', 'inventario.json']) rmSync(`dist/${file}`, { recursive: true, force: true })
  },
}

export default defineConfig({
  plugins: [privado, vue()],
  // Solo local. El sondeo es necesario en /mnt/ desde WSL.
  server: { host: '127.0.0.1', port: 5173, strictPort: true, watch: { usePolling: true, interval: 800 } },
  preview: { host: '127.0.0.1' },
  test: {
    environment: 'happy-dom',
    include: ['tests/**/*.test.ts'],
    coverage: {
      include: ['src/**/*.{ts,vue}', 'scripts/catalog-transform.mjs', 'scripts/recipes-transform.mjs'],
      exclude: ['src/main.ts', 'src/lib/types.ts'],
      reportsDirectory: '../tests/output/front/coverage',
      thresholds: { branches: 90, functions: 90, lines: 90, statements: 90 },
    },
  },
})
