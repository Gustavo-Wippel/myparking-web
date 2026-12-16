import { expect, test, type Page } from '@playwright/test';
import { STATE } from './support/env';

// A T3.2: o api.ts no navegador. O Vite serve os módulos de src/ no dev, e o teste os importa na página.

/** Chama o api.ts dentro da página e devolve o `code` do erro (ou "OK"). */
function callApi(page: Page, method: 'get' | 'post' | 'put', path: string, body?: unknown) {
  return page.evaluate(
    async ({ method, path, body }) => {
      const module = '/src/api/api.ts';
      const { api, toApiError } = await import(/* @vite-ignore */ module);
      try {
        await api.request({ method, url: path, data: body });
        return 'OK';
      } catch (error) {
        return toApiError(error).code as string;
      }
    },
    { method, path, body },
  );
}

test.describe('com a Sessão do Gestor', () => {
  test.use({ storageState: STATE.manager });

  test('o PUT leva o X-XSRF-TOKEN igual ao cookie; sem ele, a API recusa (ADR 0012)', async ({ page }) => {
    await page.goto('/unidades');
    const wrongPassword = { currentPassword: 'errada-de-proposito', newPassword: 'nao-importa' };

    // Pelo api.ts: o header vai junto, o CSRF passa e quem responde é a regra da senha.
    const sent = page.waitForRequest((request) => request.url().endsWith('/auth/password'));
    expect(await callApi(page, 'put', '/auth/password', wrongPassword)).toBe('WRONG_CURRENT_PASSWORD');

    // O header é igual ao cookie que foi NA MESMA requisição. Comparar com o cookie de antes ou de depois
    // falharia: a API grava um XSRF-TOKEN novo a cada resposta autenticada (o /auth/me da abertura, por
    // exemplo), e o axios lê o cookie de novo a cada requisição.
    const request = await sent;
    const cookieSent = (await request.headerValue('cookie'))?.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/)?.[1];
    expect(cookieSent, 'o navegador mandou o cookie XSRF-TOKEN').toBeDefined();
    expect(await request.headerValue('x-xsrf-token')).toBe(cookieSent);

    // Um fetch sem o header, como faria um site malicioso: o navegador manda o cookie da Sessão, e a API recusa.
    const forged = await page.evaluate(async (body) => {
      const response = await fetch('/auth/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      return { status: response.status, code: (await response.json()).code };
    }, wrongPassword);
    expect(forged).toEqual({ status: 403, code: 'ACCESS_DENIED' });
  });
});

test.describe('sem Sessão (RN-07)', () => {
  test('um 401 numa tela logada leva ao login', async ({ page }) => {
    await page.goto('/unidades');
    // A chamada não termina: a página troca para o login antes.
    void callApi(page, 'get', '/units').catch(() => undefined);
    await expect(page).toHaveURL(/\/login$/);
  });

  test('na tela de login, a senha errada fica na tela', async ({ page }) => {
    await page.goto('/login');
    const code = await callApi(page, 'post', '/auth/login', {
      email: 'ninguem@e2e.test',
      password: 'senha-errada-de-proposito',
    });
    expect(code).toBe('INVALID_CREDENTIALS');
    await expect(page).toHaveURL(/\/login$/);
  });
});
