import { expect, test, type Page } from '@playwright/test';
import type { RegisteredUserResponse } from '../src/api/types';
import { ApiClient } from './support/api';
import { passwordLink } from './support/mailpit';
import { runData } from './support/run';

// A T4.2: as telas de senha, com os links de verdade, lidos no Mailpit. Cada teste começa sem Sessão.

const RULE_LENGTH = 'De 15 a 64 caracteres (espaços e acentos valem)';

/** O id da rodada (o que vem depois de "e2e-" no slug), para os e-mails desta rodada. */
function runId(): string {
  return runData().tenant.slug.slice('e2e-'.length);
}

function rule(page: Page, text: string) {
  return page.getByRole('list', { name: 'Regras da senha' }).getByRole('listitem').filter({ hasText: text });
}

async function fillNewPassword(page: Page, password: string) {
  await page.getByLabel('Nova senha').fill(password);
  await page.getByLabel('Repita a senha').fill(password);
}

test('o Convite: o token sai da barra, as regras ao digitar e o link vale uma vez', async ({ page, playwright, request }) => {
  // Uma pessoa nova desta rodada, cadastrada pelo Gestor: o teste só define a senha de quem ele criou.
  const { manager, tenant } = runData();
  const email = `senha-${runId()}@e2e.test`;
  const gestor = await ApiClient.open(playwright);
  await gestor.login(manager.email, manager.password, tenant.slug);
  await gestor.post<RegisteredUserResponse>('/users', { name: 'Senha E2E', email, role: 'OPERATOR' });
  await gestor.dispose();
  const link = await passwordLink(request, email);
  expect(new URL(link).pathname).toBe('/definir-senha');

  await test.step('ao abrir o link, o token sai da barra (RN-05)', async () => {
    await page.goto(link);
    await expect(page.getByRole('heading', { name: 'Defina a sua senha' })).toBeVisible();
    expect(page.url()).not.toContain('token');
    expect(await page.evaluate(() => window.location.hash)).toBe('');
  });

  await test.step('"Senh@Curta1" mostra o tamanho que falta e não habilita o botão', async () => {
    await fillNewPassword(page, 'Senh@Curta1');
    await expect(rule(page, RULE_LENGTH)).toHaveAttribute('data-state', 'missing');
    await expect(rule(page, 'Pelo menos uma letra maiúscula')).toHaveAttribute('data-state', 'ok');
    await expect(page.getByRole('button', { name: 'Definir senha' })).toBeDisabled();
  });

  await test.step('o e-mail como senha passa no front, e o erro da API aparece no campo', async () => {
    // Maiúscula, número (o 2 de "e2e") e especiais ("@", "-", "."): as regras do front passam;
    // a API recusa porque é o e-mail, e o link continua valendo.
    await fillNewPassword(page, email.charAt(0).toUpperCase() + email.slice(1));
    await page.getByRole('button', { name: 'Definir senha' }).click();
    await expect(page.getByText('Essa senha é fácil de adivinhar. Escolha outra.')).toBeVisible();
    await expect(page).toHaveURL(/\/definir-senha$/);
  });

  // 64 code points com o emoji, mas 65 unidades UTF-16: se o front contasse pelo .length, não habilitaria.
  const password = `É1!${'a'.repeat(60)}😀`;
  await test.step('com acento e emoji, o front conta como a API, e a senha é aceita', async () => {
    await fillNewPassword(page, password);
    await expect(rule(page, RULE_LENGTH)).toHaveAttribute('data-state', 'ok');
    await page.getByRole('button', { name: 'Definir senha' }).click();
    await expect(page).toHaveURL(/\/login\?aviso=senha-definida$/);
    await expect(page.getByRole('status').filter({ hasText: 'Senha definida.' })).toBeVisible();

    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Senha').fill(password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/estadias$/);
  });

  await test.step('o link usado de novo mostra o erro da API, com o código', async () => {
    // Sai pelo botão, e não limpando os cookies: com a tela ainda carregando, uma chamada voltaria 401 e o
    // front iria para o login no meio da próxima navegação.
    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto(link);
    await fillNewPassword(page, `Outra${password}`.slice(0, 40));
    await page.getByRole('button', { name: 'Definir senha' }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Este link é inválido ou venceu. Peça um novo.');
    await expect(alert).toContainText(/Código: [0-9a-f-]{36}/);
    await expect(page.getByRole('link', { name: 'Pedir um novo link' })).toBeVisible();
  });
});

test('o "esqueci a senha" responde igual, exista o e-mail ou não, e o link abre a redefinição', async ({ page, request }) => {
  const { operator } = runData();
  const previous = await passwordLink(request, operator.email); // o Convite do setup

  await page.goto('/login');
  await page.getByRole('link', { name: 'Esqueci minha senha' }).click();
  await expect(page).toHaveURL(/\/esqueci-a-senha$/);

  await test.step('um e-mail incompleto não habilita o envio', async () => {
    await page.getByLabel('E-mail').fill('gina@demo-a');
    await expect(page.getByText('Digite um e-mail completo, como nome@empresa.com.br.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enviar o link' })).toBeDisabled();
  });

  async function ask(email: string): Promise<string> {
    await page.getByLabel('E-mail').fill(email);
    await page.getByRole('button', { name: 'Enviar o link' }).click();
    const answer = page.getByRole('status').filter({ hasText: 'O link vale por 30 minutos' });
    await expect(answer).toBeVisible();
    return (await answer.innerText()).trim();
  }

  const unknown = await ask(`ninguem-${runId()}@e2e.test`);
  const known = await ask(operator.email);
  await test.step('a mesma resposta para os dois (ADR 0015)', async () => {
    expect(unknown).toContain('Se o e-mail estiver cadastrado, você receberá um link.');
    expect(known).toBe(unknown);
  });

  await test.step('o link da redefinição abre a tela de senha nova, sem o token na barra', async () => {
    // Só abre: definir a senha aqui encerraria as Sessões do Operador, que os outros testes usam.
    const link = await passwordLink(request, operator.email, previous);
    expect(new URL(link).pathname).toBe('/redefinir-senha');
    await page.goto(link);
    await expect(page.getByRole('heading', { name: 'Crie uma senha nova' })).toBeVisible();
    expect(page.url()).not.toContain('token');
  });

  await test.step('um F5 depois disso pede o link de novo: o token não está mais em lugar nenhum', async () => {
    await page.reload();
    await expect(page.getByRole('alert')).toContainText('Abra de novo o link do e-mail.');
    await expect(page.getByRole('button', { name: 'Definir senha' })).toHaveCount(0);
  });
});
