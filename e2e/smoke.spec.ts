import { expect, test } from '@playwright/test';
import { STATE } from './support/env';

test.use({ storageState: STATE.manager });

test('o front abre com a Sessão do Gestor criada no setup', async ({ page }) => {
  await page.goto('/unidades');
  await expect(page.getByRole('heading', { name: 'Unidades' })).toBeVisible();

  // A Sessão do setup vale no navegador: o /auth/me, pela mesma origem, reconhece o Gestor.
  const me = await page.request.get('/auth/me');
  expect(me.status()).toBe(200);
  expect((await me.json()).role).toBe('MANAGER');
});
