import { expect, test, type Locator, type Page } from '@playwright/test';
import { STATE } from './support/env';
import { runData } from './support/run';

// A T6.1: Unidades e Tabela de preços. O Gestor cria e define; a Consultora vê o mesmo, sem os botões.
// Os dois testes dividem a Unidade da rodada, por isso rodam em ordem.
test.describe.configure({ mode: 'serial' });

const UNIT = { name: 'Unidade Aeroporto Ação', address: 'Av. das Nações, 1500', city: 'Curitiba', state: 'pr' };

async function fillRates(group: Locator, values: [string, string, string, string, string]) {
  const labels = ['Tolerância (min)', 'Primeira hora (R$)', 'Fração (min)', 'Preço da fração (R$)', 'Teto diário (R$)'];
  for (const [i, label] of labels.entries()) {
    await group.getByLabel(label).fill(values[i]);
  }
}

function rowOf(page: Page, name: string) {
  return page.getByRole('table', { name: 'Unidades' }).getByRole('row').filter({ hasText: name });
}

function currentValue(page: Page, rule: string) {
  // Pelo começo do cabeçalho da linha: a dica da "Fração" também fala em "primeira hora".
  const table = page.getByRole('table', { name: 'Valores da tabela vigente' });
  return table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: new RegExp(`^${rule}`) }) });
}

test.describe('com a Sessão do Gestor', () => {
  test.use({ storageState: STATE.manager });

  test('o Gestor cria uma Unidade, edita e define a Tabela de preços', async ({ page }) => {
    await page.goto('/unidades');
    await expect(page.getByText(`Os pátios de ${runData().tenant.name}.`, { exact: false })).toBeVisible();

    await test.step('cria a Unidade com as Vagas; a API põe a UF em maiúsculas', async () => {
      await page.getByRole('button', { name: 'Nova Unidade' }).click();
      const form = page.getByRole('form', { name: 'Nova Unidade' });
      await form.getByRole('button', { name: 'Salvar' }).click();
      await expect(form.getByText('Nome é obrigatório')).toBeVisible(); // a tela ajuda antes de chamar a API
      await form.getByLabel('Nome').fill(UNIT.name);
      await form.getByLabel('Endereço').fill(UNIT.address);
      await form.getByRole('textbox', { name: /^Cidade/ }).fill(UNIT.city); // só o campo: "Capacidade" também contém "cidade"
      await form.getByLabel('UF').fill(UNIT.state);
      await form.getByLabel('Vagas de carro').fill('-1');
      await form.getByRole('button', { name: 'Salvar' }).click();
      await expect(form.getByText('Capacidade de carros deve ser um número inteiro, sem sinal')).toBeVisible();
      await expect(form.getByText('Capacidade de motos é obrigatória')).toBeVisible();
      await form.getByLabel('Vagas de carro').fill('40');
      await form.getByLabel('Vagas de moto').fill('10');
      await form.getByRole('button', { name: 'Salvar' }).click();
      await expect(page.getByRole('status').filter({ hasText: `${UNIT.name} criada.` })).toBeVisible();
      await expect(rowOf(page, UNIT.name)).toContainText('Curitiba/PR');
      await expect(rowOf(page, UNIT.name)).toContainText('40 carros · 10 motos');
    });

    await test.step('a busca no navegador ignora maiúsculas e acentos (RN-09)', async () => {
      const search = page.getByRole('searchbox', { name: 'Buscar Unidade' });
      await search.fill('ACAO');
      await expect(rowOf(page, UNIT.name)).toBeVisible();
      await search.fill('nenhuma-unidade-assim');
      await expect(page.getByText('Nada encontrado para essa busca.')).toBeVisible();
      await search.clear();
    });

    await test.step('edita o endereço', async () => {
      await rowOf(page, UNIT.name).getByRole('button', { name: 'Editar' }).click();
      const form = page.getByRole('form', { name: 'Editar Unidade' });
      await expect(form.getByLabel('Nome')).toHaveValue(UNIT.name);
      await form.getByLabel('Endereço').fill('Av. das Nações, 1600');
      await form.getByRole('button', { name: 'Salvar' }).click();
      await expect(page.getByRole('status').filter({ hasText: `${UNIT.name} atualizada.` })).toBeVisible();
      await expect(rowOf(page, UNIT.name)).toContainText('Av. das Nações, 1600');
    });

    await test.step('sem tabela, a tela avisa e abre a primeira versão', async () => {
      await rowOf(page, UNIT.name).getByRole('link', { name: 'Tabela de preços' }).click();
      await expect(page.getByRole('heading', { name: `Tabela de preços: ${UNIT.name}` })).toBeVisible();
      await expect(page.getByText('A Unidade ainda não tem Tabela de preços.')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Primeira versão' })).toBeVisible();
    });

    const car = page.getByRole('group', { name: 'Carro' });
    const motorcycle = page.getByRole('group', { name: 'Moto' });
    await test.step('o teto menor que a primeira hora e as três casas não saem da tela', async () => {
      await fillRates(car, ['10', '12,00', '15', '3,005', '10,00']);
      await fillRates(motorcycle, ['10', '6,00', '15', '1,50', '30,00']);
      await page.getByRole('button', { name: 'Salvar tabela' }).click();
      await expect(car.getByText('Teto diário deve ser maior ou igual ao valor da primeira hora')).toBeVisible();
      await expect(car.getByText('Valor da Fração deve ter no máximo duas casas decimais')).toBeVisible();
    });

    await test.step('a primeira versão vira a vigente, com os valores em reais', async () => {
      await fillRates(car, ['10', '12', '15', '3,5', '60']);
      await page.getByRole('button', { name: 'Salvar tabela' }).click();
      await expect(page.getByText('Nova versão salva. Ela já é a vigente.')).toBeVisible();
      await expect(currentValue(page, 'Primeira hora')).toContainText(/R\$\s12,00.*R\$\s6,00/);
      await expect(currentValue(page, 'Fração')).toContainText(/R\$\s3,50 a cada 15 min/);
      await expect(page.getByText(/^Vigente desde \d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}$/)).toBeVisible();
    });

    await test.step('uma nova versão passa a ser a vigente, também depois do F5', async () => {
      await page.getByRole('button', { name: 'Definir nova versão' }).click();
      await expect(car.getByLabel('Primeira hora (R$)')).toHaveValue('12,00'); // começa da vigente
      await car.getByLabel('Primeira hora (R$)').fill('14,00');
      await page.getByRole('button', { name: 'Salvar nova versão' }).click();
      await expect(currentValue(page, 'Primeira hora')).toContainText(/R\$\s14,00/);
      await page.reload();
      await expect(currentValue(page, 'Primeira hora')).toContainText(/R\$\s14,00/);
    });
  });
});

test.describe('com a Sessão da Consultora', () => {
  test.use({ storageState: STATE.consultant });

  test('a Consultora vê as Unidades e a Tabela, sem os botões de alterar', async ({ page }) => {
    await page.goto('/unidades');
    await expect(page.getByRole('navigation', { name: 'Menu' }).getByRole('link')).toHaveText(['Início', 'Unidades', 'Estadias']);
    await expect(page.getByText('Consultor', { exact: true })).toBeVisible();
    const row = rowOf(page, UNIT.name);
    await expect(row).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nova Unidade' })).toHaveCount(0);
    await expect(row.getByRole('button', { name: 'Editar' })).toHaveCount(0);

    await row.getByRole('link', { name: 'Tabela de preços' }).click();
    await expect(currentValue(page, 'Primeira hora')).toContainText(/R\$\s14,00/);
    await expect(page.getByRole('button', { name: 'Definir nova versão' })).toHaveCount(0);
  });
});
