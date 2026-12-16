import { expect, test } from '@playwright/test';
import type { TeamMemberResponse, UnitResponse, VehicleCatalogResponse } from '../src/api/types';
import { ApiClient } from './support/api';
import { STATE } from './support/env';
import { runData } from './support/run';

// A T6.3: o Operador faz o Check-in e o Checkout pelas telas, na Unidade atribuída a ele.
test.use({ storageState: STATE.operator });

const RATES = { toleranceMinutes: 10, firstHourPrice: 12, fractionMinutes: 15, fractionPrice: 3, dailyCap: 60 };

test('o Operador vê só a Unidade dele, faz o Check-in e o Checkout', async ({ page, playwright }) => {
  const run = runData();
  const id = run.tenant.slug.slice('e2e-'.length);

  // O Gestor prepara pela API: duas Unidades com tabela, e só a primeira atribuída ao Operador.
  const gestor = await ApiClient.open(playwright);
  await gestor.login(run.manager.email, run.manager.password, run.tenant.slug);
  const mine = await gestor.post<UnitResponse>('/units', { name: `Pátio do Operador ${id}`, address: 'Rua A, 1', city: 'Joinville', state: 'SC', capacity: { car: 50, motorcycle: 20 }, overCapacityAllowed: false });
  const other = await gestor.post<UnitResponse>('/units', { name: `Pátio de Outro ${id}`, address: 'Rua B, 2', city: 'Joinville', state: 'SC', capacity: { car: 50, motorcycle: 20 }, overCapacityAllowed: false });
  for (const unit of [mine, other]) {
    await gestor.put(`/units/${unit.id}/price-table`, { car: RATES, motorcycle: RATES });
  }
  const operator = (await gestor.get<TeamMemberResponse[]>('/users')).find((m) => m.email === run.operator.email)!;
  await gestor.put(`/users/${operator.id}/units`, { unitIds: [mine.id] });
  const catalog = await gestor.get<VehicleCatalogResponse>('/vehicle-catalog');
  await gestor.dispose();
  const brand = catalog.brands[0];
  const model = brand.models.find((m) => m.type === 'CAR')!;

  await page.goto('/estadias');
  const unitSelect = page.getByRole('button', { name: /Unidade/ });

  await test.step('o Operador vê só a Unidade atribuída a ele', async () => {
    await expect(unitSelect).toContainText(mine.name);
    await unitSelect.click();
    await expect(page.getByRole('option')).toHaveText([mine.name]);
    await page.keyboard.press('Escape');
    await expect(page.getByText('Só as Unidades atribuídas a você.')).toBeVisible();
  });

  const plate = 'BRA2E19';
  const row = page.getByRole('table', { name: 'Estadias em aberto' }).getByRole('row').filter({ hasText: plate });
  async function checkIn(typed: string) {
    await page.getByRole('button', { name: 'Check-in' }).click();
    const dialog = page.getByRole('dialog', { name: 'Check-in' }); // pelo nome: a lista de Modelo, fechando, também é um dialog
    await dialog.getByLabel('Placa').fill(typed);
    await dialog.getByRole('button', { name: /Marca/ }).click();
    await page.getByRole('option', { name: brand.name, exact: true }).click();
    await dialog.getByRole('button', { name: /Modelo/ }).click();
    await page.getByRole('option', { name: new RegExp(`^${model.name}`) }).click();
    await expect(dialog.getByText('Tipo: Carro, pelo Catálogo de veículos.', { exact: false })).toBeVisible();
    await dialog.getByRole('button', { name: 'Registrar entrada' }).click();
    return dialog;
  }

  await test.step('o Check-in aparece na lista com quem o fez', async () => {
    const dialog = await checkIn('bra-2e19'); // minúsculas e hífen: a API normaliza
    await expect(dialog).toBeHidden();
    await expect(row).toContainText(`${brand.name} ${model.name}`);
    await expect(row).toContainText(run.operator.name);
    await expect(row).toContainText('Hoje,');
  });

  await test.step('a placa repetida na mesma Unidade mostra o erro da API, com o código', async () => {
    const dialog = await checkIn(plate);
    await expect(dialog.getByText('Esta placa já tem uma Estadia em aberto nesta Unidade.', { exact: false })).toBeVisible();
    await expect(dialog.getByText(/código: [0-9a-f-]{36}/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(row).toHaveCount(1);
  });

  await test.step('o Checkout mostra o valor em reais e quem o fez', async () => {
    await row.getByRole('button', { name: 'Checkout' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(`Checkout de ${plate}`);
    await dialog.getByRole('button', { name: 'Confirmar saída' }).click();
    await expect(dialog.getByRole('heading', { name: 'Checkout feito' })).toBeVisible();
    // Saiu dentro da Tolerância (10 min): não paga.
    await expect(dialog.getByRole('status')).toContainText(/R\$\s0,00/);
    await expect(dialog).toContainText(`por ${run.operator.name}`);
    await dialog.getByRole('button', { name: 'Fechar' }).last().click(); // o do rodapé; o primeiro é o X
    await expect(row).toHaveCount(0);
    await expect(page.getByText('Nenhuma Estadia em aberto', { exact: true })).toBeVisible();
  });
});
