import { expect, test, type Page } from '@playwright/test';
import { adminCredentials } from './support/env';
import { runData } from './support/run';

// A T4.1: entrar no sistema pelas telas. Cada teste começa sem Sessão.

async function fillLogin(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

function menu(page: Page) {
  return page.getByRole('navigation', { name: 'Menu' }).getByRole('link');
}

test('o Gestor entra direto, vê o menu dele e continua logado depois do F5', async ({ page }) => {
  const { manager, tenant } = runData();
  await fillLogin(page, manager.email, manager.password);

  await expect(page).toHaveURL(/\/inicio$/);
  await expect(menu(page)).toHaveText(['Início', 'Unidades', 'Equipe', 'Estadias']);
  const bar = page.getByRole('banner');
  await expect(bar).toContainText(manager.name);
  await expect(bar).toContainText(tenant.name);
  // O chip do Perfil: exato, porque o nome da pessoa (Gestora E2E) também contém a palavra.
  await expect(bar.getByText('Gestor', { exact: true })).toBeVisible();

  // O F5: a página recarrega, o cookie HttpOnly continua no navegador, e o /auth/me reconhece a Sessão.
  await page.reload();
  await expect(page).toHaveURL(/\/inicio$/);
  await expect(bar).toContainText(manager.name);
});

test('o Operador vê só o Início e as Estadias', async ({ page }) => {
  const { operator } = runData();
  await fillLogin(page, operator.email, operator.password);

  await expect(page).toHaveURL(/\/inicio$/);
  await expect(menu(page)).toHaveText(['Início', 'Estadias']);
  await expect(page.getByRole('banner').getByText('Operador', { exact: true })).toBeVisible();
});

test('o Admin escolhe a Plataforma ou uma Empresa, com a busca', async ({ page }) => {
  const admin = adminCredentials();
  const { tenant } = runData();
  await fillLogin(page, admin.email, admin.password);

  const options = page.getByRole('navigation', { name: 'Empresas' }).getByRole('button');
  await expect(options.first()).toContainText('Plataforma');

  // A busca ignora maiúsculas e acentos e procura no nome e no slug (RN-09).
  const search = page.getByRole('searchbox', { name: 'Buscar Empresa' });
  await search.fill('demo b');
  await expect(options).toHaveCount(1);
  await expect(options).toContainText('Estacionamento Demo B');
  await search.fill('nenhuma-empresa-com-este-nome');
  await expect(page.getByText('Nenhuma Empresa ativa com esse nome.')).toBeVisible();

  // Entra na Empresa da rodada, e não na demo-b, para não deixar rastro do Admin nos dados da demonstração.
  await search.fill(tenant.slug);
  await options.filter({ hasText: tenant.name }).click();
  await expect(page).toHaveURL(/\/inicio$/);
  await expect(menu(page)).toHaveText(['Início', 'Unidades', 'Equipe', 'Estadias']);
  const bar = page.getByRole('banner');
  await expect(bar).toContainText(`em ${tenant.name}`);
  // Numa Empresa, o role do Admin é MANAGER; o chip diz Admin pelo platformAdmin da resposta.
  await expect(bar.getByText('Admin', { exact: true })).toBeVisible();

  // Trocar de Empresa é sair e entrar de novo (RN-03).
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await fillLogin(page, admin.email, admin.password);
  await options.filter({ hasText: 'Plataforma' }).click();
  await expect(page).toHaveURL(/\/empresas$/);
  await expect(menu(page)).toHaveText(['Empresas']);
  await expect(page.getByRole('banner')).toContainText('Plataforma');
});

test('depois de sair, as telas logadas levam ao login', async ({ page }) => {
  const { manager } = runData();
  await fillLogin(page, manager.email, manager.password);
  await expect(page).toHaveURL(/\/inicio$/);

  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/estadias');
  await expect(page).toHaveURL(/\/login$/);
});

test('a senha errada mostra a mensagem e o código na própria tela', async ({ page }) => {
  const { manager } = runData();
  await fillLogin(page, manager.email, 'Senha-Errada-De-Proposito-1');

  const alert = page.getByRole('alert');
  await expect(alert).toContainText('E-mail ou senha incorretos.');
  // O requestId que a API devolveu, para achar a tentativa no log (T3.2).
  await expect(alert).toContainText(/Código: [0-9a-f-]{36}/);
  await expect(page).toHaveURL(/\/login$/);
});

test('o aviso de Empresa suspensa aparece no login', async ({ page }) => {
  await page.goto('/login?aviso=empresa-suspensa');
  await expect(page.getByRole('alert')).toContainText('Esta Empresa está suspensa.');
});
