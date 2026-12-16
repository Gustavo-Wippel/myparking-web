import { expect, test } from '@playwright/test';
import type { TenantResponse, UnitResponse, Paged } from '../src/api/types';
import { ApiClient } from './support/api';
import { adminCredentials, STATE } from './support/env';
import { runData } from './support/run';

// A T7.1: as garantias do backend vistas pela borda, como um usuário as encontraria nas telas.

test.describe('com a Sessão do Operador', () => {
  test.use({ storageState: STATE.operator });

  test('o Operador tenta uma tela de Gestor: 403 com o código, e continua logado (RN-01, RN-07)', async ({ page }) => {
    await page.goto('/equipe'); // fora do menu dele: só a URL digitada
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Você não tem permissão para esta ação.');
    await expect(alert).toContainText(/Código: [0-9a-f-]{36}/);
    await expect(page).toHaveURL(/\/equipe$/); // não foi para o login
    await page.getByRole('link', { name: 'Voltar para o início' }).click();
    await expect(page).toHaveURL(/\/inicio$/);
    await expect(page.getByRole('navigation', { name: 'Menu' }).getByRole('link')).toHaveText(['Início', 'Estadias']);
  });

  test('o endereço de uma Unidade que não é dele responde 404, como uma que não existe (RN-15 da análise 003)', async ({ page, playwright }) => {
    const run = runData();
    const gestor = await ApiClient.open(playwright);
    await gestor.login(run.manager.email, run.manager.password, run.tenant.slug);
    const other = await gestor.post<UnitResponse>('/units', { name: 'Pátio sem o Operador', address: 'Rua C, 3', city: 'Joinville', state: 'SC', capacity: { car: 50, motorcycle: 20 }, overCapacityAllowed: false });
    await gestor.dispose();

    await page.goto(`/estadias?unidade=${other.id}`);
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Unidade não encontrada');
    await expect(alert).toContainText(/Código: [0-9a-f-]{36}/);
    await expect(page.getByRole('button', { name: 'Check-in' })).toHaveCount(0);
  });
});

test.describe('com a Sessão do Gestor da rodada', () => {
  test.use({ storageState: STATE.manager });

  test('o Gestor da Empresa e2e-* não vê nada da demo-a, nem pedindo outra Empresa num header', async ({ page, playwright }) => {
    // As Unidades da demo-a, lidas pelo Admin numa Sessão dele na demo-a.
    const admin = await ApiClient.open(playwright);
    const credentials = adminCredentials();
    await admin.login(credentials.email, credentials.password, 'demo-a');
    const demoUnits = (await admin.get<UnitResponse[]>('/units')).map((unit) => unit.name);
    await admin.dispose();
    // Uma Unidade da rodada, para a lista do Gestor não estar vazia (vazia, a comparação abaixo não provaria nada).
    const run = runData();
    const gestor = await ApiClient.open(playwright);
    await gestor.login(run.manager.email, run.manager.password, run.tenant.slug);
    const own = await gestor.post<UnitResponse>('/units', { name: 'Pátio da rodada', address: 'Rua D, 4', city: 'Joinville', state: 'SC', capacity: { car: 50, motorcycle: 20 }, overCapacityAllowed: false });
    await gestor.dispose();

    await page.goto('/unidades');
    await expect(page.getByRole('heading', { name: 'Unidades' })).toBeVisible();
    const table = page.getByRole('table', { name: 'Unidades' });
    for (const name of demoUnits) {
      await expect(table.getByText(name, { exact: true })).toHaveCount(0);
    }

    // A Empresa vem só do JWT (ADR 0012): um header pedindo a demo-a não muda nada.
    const lists = await page.evaluate(async () => {
      const plain = await (await fetch('/units')).json();
      const forged = await (await fetch('/units', { headers: { 'X-Tenant-ID': 'demo-a', 'X-Tenant': 'demo-a' } })).json();
      return { plain, forged };
    });
    expect(lists.forged).toEqual(lists.plain);
    const names = (lists.forged as UnitResponse[]).map((unit) => unit.name);
    expect(names).toContain(own.name);
    expect(names.filter((name) => demoUnits.includes(name))).toEqual([]);
  });
});

test('o Admin suspende a Empresa, e a próxima ação do Gestor leva ao login com o aviso (RN-07)', async ({ page, playwright }) => {
  const run = runData();
  // O Gestor entra pela tela, numa Sessão só deste teste: na suspensão, o front encerra a Sessão, e a
  // Sessão salva do setup tem de continuar valendo para os outros testes.
  await page.goto('/login');
  await page.getByLabel('E-mail').fill(run.manager.email);
  await page.getByLabel('Senha').fill(run.manager.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/);

  const admin = await ApiClient.open(playwright);
  const credentials = adminCredentials();
  await admin.login(credentials.email, credentials.password, null);
  const tenant = (await admin.get<Paged<TenantResponse>>(`/platform/tenants?q=${run.tenant.slug}`)).content.find(
    (t) => t.slug === run.tenant.slug,
  )!;
  await admin.post(`/platform/tenants/${tenant.id}/suspend`, { reason: 'Prova E2E da suspensão.' });
  try {
    // A próxima ação: abrir a Equipe chama a API, que responde 403 TENANT_SUSPENDED.
    await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Equipe' }).click();
    await expect(page).toHaveURL(/\/login\?aviso=empresa-suspensa$/);
    await expect(page.getByRole('alert')).toContainText('Esta Empresa está suspensa.');
    // O front encerrou a Sessão: a URL de uma tela logada volta ao login.
    await page.goto('/unidades');
    await expect(page).toHaveURL(/\/login$/);
  } finally {
    await admin.post(`/platform/tenants/${tenant.id}/reactivate`);
    await admin.dispose();
  }
});
