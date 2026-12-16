import { expect, test, type Page } from '@playwright/test';
import type { UnitResponse } from '../src/api/types';
import { ApiClient } from './support/api';
import { STATE } from './support/env';
import { passwordLink } from './support/mailpit';
import { runData } from './support/run';

// A T6.2: a Equipe, com a Sessão do Gestor da rodada.
test.use({ storageState: STATE.manager });

function rowOf(page: Page, email: string) {
  return page.getByRole('table', { name: 'Equipe' }).getByRole('row').filter({ hasText: email });
}

test('o Gestor cadastra, atribui Unidades, muda o Perfil e revoga', async ({ page, playwright, request }) => {
  const run = runData();
  const id = run.tenant.slug.slice('e2e-'.length);
  const person = { name: 'Operador Equipe E2E', email: `equipe-${id}@e2e.test` };
  const row = rowOf(page, person.email);

  // Uma Unidade para atribuir, criada pela API (a tela de Unidades já tem o próprio teste).
  const gestor = await ApiClient.open(playwright);
  await gestor.login(run.manager.email, run.manager.password, run.tenant.slug);
  const unit = await gestor.post<UnitResponse>('/units', { name: `Unidade Equipe ${id}`, address: 'Rua E2E, 1', city: 'Joinville', state: 'SC', capacity: { car: 50, motorcycle: 20 }, overCapacityAllowed: false });
  await gestor.dispose();

  await page.goto('/equipe');
  await expect(rowOf(page, run.operator.email)).toContainText('Operador');
  await expect(rowOf(page, run.consultant.email)).toContainText('Todas (leitura)');
  // A própria Gestora: o Gestor não mexe em outro Gestor (nem em si), então a linha não tem ações.
  await expect(rowOf(page, run.manager.email).getByRole('button')).toHaveCount(0);

  await test.step('o cadastro aparece com "Convite pendente", e o Convite pode ser reenviado', async () => {
    await page.getByRole('button', { name: 'Cadastrar na Equipe' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nome').fill(person.name);
    await dialog.getByLabel('E-mail').fill(person.email);
    await dialog.getByRole('button', { name: 'Enviar Convite' }).click();
    await expect(page.getByRole('status').filter({ hasText: `Convite enviado para ${person.email}.` })).toBeVisible();
    await expect(row.getByText('Convite pendente')).toBeVisible();

    const first = await passwordLink(request, person.email);
    await row.getByRole('button', { name: 'Reenviar Convite' }).click();
    await expect(row.getByRole('button', { name: 'Convite reenviado' })).toBeDisabled();
    expect(await passwordLink(request, person.email, first)).not.toBe(first); // um link novo; o anterior deixou de valer
  });

  await test.step('um e-mail que já está na Equipe mostra o erro da API, com o código', async () => {
    await page.getByRole('button', { name: 'Cadastrar na Equipe' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nome').fill('Repetido');
    await dialog.getByLabel('E-mail').fill(run.operator.email);
    await dialog.getByRole('button', { name: 'Enviar Convite' }).click();
    await expect(dialog.getByRole('alert')).toContainText(/Código: [0-9a-f-]{36}/);
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
  });

  await test.step('as Unidades atribuídas aparecem na lista', async () => {
    await expect(row).toContainText('— (atribua as Unidades)');
    await row.getByRole('button', { name: 'Unidades' }).click();
    const dialog = page.getByRole('dialog');
    // O checkbox do React Aria é um input escondido; a pessoa clica no rótulo.
    await dialog.getByText(unit.name).click();
    await expect(dialog.getByRole('checkbox', { name: unit.name })).toBeChecked();
    await dialog.getByRole('button', { name: 'Salvar' }).click();
    await expect(dialog).toBeHidden();
    await expect(row).toContainText(unit.name);
  });

  await test.step('a busca acha pelo Perfil, sem acento', async () => {
    const search = page.getByRole('searchbox', { name: 'Buscar na Equipe' });
    await search.fill('CONSULTOR');
    await expect(rowOf(page, run.consultant.email)).toBeVisible();
    await expect(row).toHaveCount(0);
    await search.clear();
  });

  await test.step('mudar o Perfil para Consultor tira as Unidades', async () => {
    await row.getByRole('button', { name: `Mudar o Perfil de ${person.name}` }).click();
    await page.getByRole('option', { name: 'Consultor' }).click();
    await expect(page.getByRole('status').filter({ hasText: `${person.name} agora é Consultor.` })).toBeVisible();
    await expect(row).toContainText('Todas (leitura)');
    await expect(row.getByRole('button', { name: 'Unidades' })).toHaveCount(0);
  });

  await test.step('depois de definir a senha, o "Convite pendente" some', async () => {
    const token = new URL(await passwordLink(request, person.email)).hash.replace('#token=', '');
    const client = await ApiClient.open(playwright);
    await client.post('/auth/password-reset/confirm', { token, password: `${id}-Senha-Equipe!1A` });
    await client.dispose();
    await page.reload();
    await expect(row).toBeVisible();
    await expect(row.getByText('Convite pendente')).toHaveCount(0);
  });

  await test.step('revogar pede a confirmação, e a pessoa vira "Desligado"', async () => {
    await row.getByRole('button', { name: 'Revogar' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText(`Revogar o Vínculo de ${person.name}?`);
    await dialog.getByRole('button', { name: 'Revogar' }).click();
    await expect(dialog).toBeHidden();
    await expect(row.getByText('Desligado')).toBeVisible();
    await expect(row.getByRole('button')).toHaveCount(0);
  });
});
