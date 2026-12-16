import { expect, test, type Page } from '@playwright/test';
import type { StayResponse, UnitResponse, VehicleCatalogResponse } from '../src/api/types';
import { ApiClient } from './support/api';
import { STATE } from './support/env';
import { runData } from './support/run';

// O plano 004, Fase 8: a Capacidade da Unidade nas telas (plano 005 da API). Uma Unidade com 1 Vaga de carro
// e nenhuma de moto, criada para este teste: o Início, o 409 da Capacidade e a lotação no Check-in.
const RATES = { toleranceMinutes: 10, firstHourPrice: 12, fractionMinutes: 15, fractionPrice: 3, dailyCap: 60 };

function card(page: Page, name: string) {
  return page.getByRole('region', { name: `Vagas de ${name}` });
}

test.describe('com a Sessão do Gestor', () => {
  test.use({ storageState: STATE.manager });

  test('o Início mostra as Vagas, a Capacidade não desce abaixo da Ocupação e a Unidade lotada recusa o Check-in', async ({
    page,
    playwright,
  }) => {
    const run = runData();
    const id = run.tenant.slug.slice('e2e-'.length);
    const name = `Pátio Pequeno ${id}`;

    // O Gestor prepara pela API: a Unidade, a tabela e um carro dentro. A única Vaga de carro fica ocupada.
    const gestor = await ApiClient.open(playwright);
    await gestor.login(run.manager.email, run.manager.password, run.tenant.slug);
    const unit = await gestor.post<UnitResponse>('/units', {
      name,
      address: 'Rua das Vagas, 1',
      city: 'Joinville',
      state: 'SC',
      capacity: { car: 1, motorcycle: 0 },
      overCapacityAllowed: false,
    });
    await gestor.put(`/units/${unit.id}/price-table`, { car: RATES, motorcycle: RATES });
    const catalog = await gestor.get<VehicleCatalogResponse>('/vehicle-catalog');
    const brand = catalog.brands[0];
    const model = brand.models.find((m) => m.type === 'CAR')!;
    await gestor.post<StayResponse>(`/units/${unit.id}/stays`, { licensePlate: 'VAG1A11', brand: brand.name, model: model.name });
    await gestor.dispose();

    await test.step('o Início mostra a Unidade lotada: 0 livres, 1 de 1 ocupadas; sem Vagas de moto', async () => {
      await page.goto('/inicio');
      const cars = card(page, name).getByRole('group', { name: 'Carros' });
      await expect(cars).toContainText('0 livres');
      await expect(cars).toContainText('1 de 1 ocupadas');
      await expect(cars.getByText('Lotada')).toBeVisible();
      await expect(card(page, name).getByRole('group', { name: 'Motos' })).toContainText('Não recebe motos');
    });

    const row = page.getByRole('table', { name: 'Unidades' }).getByRole('row').filter({ hasText: name });
    await test.step('a Capacidade abaixo da Ocupação mostra o erro da API (409)', async () => {
      await page.goto('/unidades');
      await row.getByRole('button', { name: 'Editar' }).click();
      const form = page.getByRole('form', { name: 'Editar Unidade' });
      await expect(form.getByLabel('Vagas de carro')).toHaveValue('1');
      await form.getByLabel('Vagas de carro').fill('0');
      await form.getByRole('button', { name: 'Salvar' }).click();
      await expect(form.getByRole('alert')).toContainText('A Capacidade para carros não pode ser 0: há 1 Vagas ocupadas.');
      await form.getByRole('button', { name: 'Cancelar' }).click();
    });

    async function checkIn(plate: string) {
      await page.goto(`/estadias?unidade=${unit.id}`);
      await page.getByRole('button', { name: 'Check-in' }).click();
      const dialog = page.getByRole('dialog', { name: 'Check-in' }); // pelo nome: a lista de Modelo, fechando, também é um dialog
      await dialog.getByLabel('Placa').fill(plate);
      await dialog.getByRole('button', { name: /Marca/ }).click();
      await page.getByRole('option', { name: brand.name, exact: true }).click();
      await dialog.getByRole('button', { name: /Modelo/ }).click();
      await page.getByRole('option', { name: new RegExp(`^${model.name}`) }).click();
      await dialog.getByRole('button', { name: 'Registrar entrada' }).click();
      return dialog;
    }

    await test.step('lotada, com a Política "recusar", o Check-in mostra o erro da API e não fecha', async () => {
      const dialog = await checkIn('VAG2B22');
      await expect(dialog.getByRole('alert')).toContainText('A Unidade está lotada para carros: 1 de 1 Vagas ocupadas.');
      await expect(dialog.getByRole('alert')).toContainText(/Código: [0-9a-f-]{36}/);
      await dialog.getByRole('button', { name: 'Cancelar' }).click();
    });

    await test.step('com a Política "permitir", o Check-in passa e o Início mostra o excedente', async () => {
      await page.goto('/unidades');
      await row.getByRole('button', { name: 'Editar' }).click();
      const form = page.getByRole('form', { name: 'Editar Unidade' });
      await form.getByText('Permitir Check-in acima da Capacidade').click();
      await form.getByRole('button', { name: 'Salvar' }).click();
      await expect(row).toContainText('aceita acima da Capacidade');

      const dialog = await checkIn('VAG2B22');
      await expect(dialog).toBeHidden();

      await page.goto('/inicio');
      const cars = card(page, name).getByRole('group', { name: 'Carros' });
      await expect(cars).toContainText('0 livres');
      await expect(cars).toContainText('2 de 1 ocupadas · 1 acima');
      await expect(card(page, name)).toContainText('Aceita acima da Capacidade');
    });
  });
});

test.describe('com a Sessão do Operador', () => {
  test.use({ storageState: STATE.operator });

  test('o Operador vê no Início só as Unidades atribuídas a ele', async ({ page }) => {
    const id = runData().tenant.slug.slice('e2e-'.length);
    await page.goto('/inicio');
    await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();
    // A Unidade do teste acima não é dele: a API filtra (RN-07 da análise 005).
    await expect(card(page, `Pátio Pequeno ${id}`)).toHaveCount(0);
  });
});
