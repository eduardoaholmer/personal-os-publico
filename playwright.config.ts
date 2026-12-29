import { defineConfig, devices } from '@playwright/test'

/**
 * Jornadas ponta a ponta no build de produção (PWA e service worker de verdade), contra o
 * Supabase local. Localmente usa o Chrome instalado; no CI, o Chromium do Playwright (PW_CHANNEL troca).
 * No CI, 'chromium' pede o navegador completo: sem canal, o Playwright usa o headless shell, que não
 * mostra notificações, e o teste dos avisos falha.
 */
const channel = process.env.PW_CHANNEL ?? (process.env.CI ? 'chromium' : 'chrome')

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: 'http://localhost:5190',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'computador',
      use: { ...devices['Desktop Chrome'], channel, viewport: { width: 1280, height: 900 } },
    },
    {
      name: 'celular',
      use: { ...devices['Pixel 7'], channel, viewport: { width: 375, height: 812 } },
    },
  ],
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:5190',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
