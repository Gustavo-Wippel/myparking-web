import { defineConfig, devices } from '@playwright/test';
import { FRONT_URL } from './e2e/support/env';

/**
 * Os testes de ponta a ponta (D8 da análise 004): o navegador abre as telas, que falam com a API de
 * verdade, no dev. Precisa da API, dos bancos e do Mailpit no ar (o README).
 *
 * Os projetos rodam nesta ordem: "setup" cria a Empresa e2e-* e as Sessões; "chromium" roda os testes;
 * "cleanup", o teardown do setup, apaga os dados e2e no fim, mesmo se algum teste falhar.
 */
export default defineConfig({
  testDir: './e2e',
  // Os testes dividem a mesma Empresa da rodada: um de cada vez deixa o que um faz visível ao seguinte.
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL: FRONT_URL,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /setup\.ts$/, teardown: 'cleanup' },
    { name: 'cleanup', testMatch: /cleanup\.ts$/ },
    { name: 'chromium', testMatch: /\.spec\.ts$/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'] } },
  ],
  // Sobe o Vite se ele não estiver no ar; se já estiver (o npm run dev aberto), usa o mesmo.
  webServer: {
    command: 'npm run dev',
    url: FRONT_URL,
    reuseExistingServer: true,
  },
});
