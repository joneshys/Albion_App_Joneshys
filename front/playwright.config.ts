import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  outputDir: '../tests/output/front/e2e',
  use: { baseURL: 'http://127.0.0.1:5173' },
  projects: [375, 768, 1280].map((width) => ({ name: `${width}px`, use: { viewport: { width, height: 800 } } })),
  webServer: { command: 'npm run dev', url: 'http://127.0.0.1:5173', reuseExistingServer: true },
})
