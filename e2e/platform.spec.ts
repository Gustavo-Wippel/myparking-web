import { expect, test, type Page } from '@playwright/test';
import { formatCnpj } from '../src/utils/format';
import { randomCnpj } from './support/data';
import { STATE } from './support/env';
import { passwordLink } from './support/mailpit';
import { runData } from './support/run';

// A T5.1: a visão do Admin na "Plataforma". O teste cadastra a própria Empresa (e2e-<rodada>-p), para
// suspender e reativar sem afetar a Empresa que os outros testes usam.
test.use({ storageState: STATE.admin });

function rowOf(page: Page, slug: string) {
  return page.getByRole('row').filter({ hasText: slug });
}

function notice(page: Page, text: string) {
  return page.getByRole('status').filter({ hasText: text });
}

test('o Admin cadastra uma Empresa e o Gestor, busca, suspende e reativa', async ({ page, request }) => {
  const id = runData().tenant.slug.slice('e2e-'.length);
  const tenant = { name: `E2E ${id} Plataforma`, slug: `e2e-${id}-p`, cnpj: randomCnpj() };
  const row = rowOf(page, tenant.slug);

  await page.goto('/empresas');
  await expect(page.getByRole('heading', { name: 'Empresas' })).toBeVisible();

  await test.step('o cadastro cria o banco e mostra a Empresa ativa', async () => {
    await page.getByRole('button', { name: 'Cadastrar Empresa' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nome').fill(tenant.name);
    await dialog.getByLabel('Slug').fill(tenant.slug);
    // Com a pontuação, como uma pessoa digitaria: a tela tira antes de mandar (a API não conserta a entrada).
    await dialog.getByLabel('CNPJ').fill(formatCnpj(tenant.cnpj));
    await dialog.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(notice(page, `${tenant.name} foi cadastrada e está ativa.`)).toBeVisible({ timeout: 60_000 });
    await expect(dialog).toBeHidden();
  });

  await test.step('o slug repetido mostra o erro da API, com o código', async () => {
    await page.getByRole('button', { name: 'Cadastrar Empresa' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nome').fill(`${tenant.name} 2`);
    await dialog.getByLabel('Slug').fill(tenant.slug);
    await dialog.getByLabel('CNPJ').fill(randomCnpj());
    await dialog.getByRole('button', { name: 'Cadastrar' }).click();
    // O 409 diz o campo que bateu: o erro aparece embaixo do Slug, com o código, e não no topo do modal.
    const slugField = dialog.getByRole('textbox', { name: 'Slug' });
    await expect(slugField).toHaveAttribute('aria-invalid', 'true');
    await expect(dialog.getByText(/^Já existe uma Empresa com este slug\. \(código: [0-9a-f-]{36}\)$/)).toBeVisible();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
  });

  await test.step('a busca acha pelo nome e pelo CNPJ, e fica na URL', async () => {
    const search = page.getByRole('searchbox', { name: 'Buscar Empresa' });
    // A busca só vai para a URL (e para a API) depois da pausa na digitação: o teste espera a URL.
    const searched = () => new URL(page.url()).searchParams.get('q');
    await search.fill(tenant.name);
    await expect.poll(searched).toBe(tenant.name);
    await expect(row).toHaveCount(1);
    await expect(page.getByRole('row')).toHaveCount(2); // o cabeçalho e a Empresa

    // O resultado da busca pelo CNPJ é a mesma linha: o teste confere a resposta dessa busca, e não só a tela.
    const byCnpj = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === '/platform/tenants' && url.searchParams.get('q') === formatCnpj(tenant.cnpj);
    });
    await search.fill(formatCnpj(tenant.cnpj));
    const found = (await (await byCnpj).json()) as { content: { slug: string }[] };
    expect(found.content.map((t) => t.slug)).toEqual([tenant.slug]);
    await expect.poll(searched).toBe(formatCnpj(tenant.cnpj));
    await expect(row).toHaveCount(1);
    await expect(row.getByText('Ativa', { exact: true })).toBeVisible();

    await page.reload();
    await expect(search).toHaveValue(formatCnpj(tenant.cnpj));
    await expect(row).toHaveCount(1);
  });

  await test.step('o Gestor cadastrado recebe o Convite no Mailpit', async () => {
    const email = `gestor-p-${id}@e2e.test`;
    await row.getByRole('button', { name: 'Cadastrar Gestor' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(tenant.name);
    await dialog.getByLabel('Nome').fill('Gestor Plataforma E2E');
    await dialog.getByLabel('E-mail').fill(email);
    await dialog.getByRole('button', { name: 'Enviar Convite' }).click();
    await expect(notice(page, `Convite enviado para ${email}.`)).toBeVisible();
    expect(new URL(await passwordLink(request, email)).pathname).toBe('/definir-senha');
  });

  await test.step('a suspensão sem motivo não sai da tela; com motivo, a Empresa fica suspensa', async () => {
    await row.getByRole('button', { name: 'Suspender' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText(`Suspender ${tenant.name}?`);
    await dialog.getByRole('button', { name: 'Suspender' }).click();
    await expect(dialog.getByText('Motivo é obrigatório')).toBeVisible();
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Motivo').fill('Teste E2E da suspensão.');
    await dialog.getByRole('button', { name: 'Suspender' }).click();
    await expect(dialog).toBeHidden();
    await expect(row.getByText('Suspensa', { exact: true })).toBeVisible();
  });

  await test.step('reativar pede a confirmação e volta a Empresa para ativa', async () => {
    await row.getByRole('button', { name: 'Reativar' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(`Reativar ${tenant.name}?`);
    await dialog.getByRole('button', { name: 'Reativar' }).click();
    await expect(dialog).toBeHidden();
    await expect(row.getByText('Ativa', { exact: true })).toBeVisible();
  });

  await test.step('o filtro de status também fica na URL', async () => {
    await page.getByRole('radio', { name: 'Suspensas' }).or(page.getByRole('button', { name: 'Suspensas' })).click();
    await expect(page).toHaveURL(/[?&]status=suspensas/);
    await expect(row).toHaveCount(0);
    await expect(page.getByText('Nenhuma Empresa encontrada')).toBeVisible();
  });
});
