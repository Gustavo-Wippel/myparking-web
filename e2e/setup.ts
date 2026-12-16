import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test as setup } from '@playwright/test';
import type { RegisteredUserResponse, TenantDetailResponse, TenantResponse } from '../src/api/types';
import { ApiClient } from './support/api';
import { newRun, type Person } from './support/data';
import { adminCredentials, AUTH_DIR, RUN_FILE, STATE } from './support/env';
import { passwordToken } from './support/mailpit';

/**
 * O projeto de setup (D8 da análise 004): roda uma vez antes dos testes e cria, pela API, uma Empresa
 * e2e-<data e hora> com um Gestor, um Operador e uma Consultora. Cada um define a senha pelo link do Convite, lido no
 * Mailpit, como uma pessoa faria. As Sessões ficam em playwright/.auth para os testes abrirem já logados.
 * O projeto "cleanup" (teardown) apaga tudo no fim, pelo limpar-e2e.sh da API.
 */
setup('cria a Empresa, o Gestor, o Operador e a Consultora da rodada', async ({ playwright, request }) => {
  setup.setTimeout(120_000);
  mkdirSync(AUTH_DIR, { recursive: true });
  const run = newRun();

  // O Admin na Sessão "Plataforma" cadastra a Empresa e espera o banco dela ficar pronto.
  const admin = await ApiClient.open(playwright);
  const credentials = adminCredentials();
  await admin.login(credentials.email, credentials.password, null);
  const tenant = await admin.post<TenantResponse>('/platform/tenants', run.tenant);
  await expect
    .poll(async () => (await admin.get<TenantDetailResponse>(`/platform/tenants/${tenant.id}`)).status, {
      message: `a Empresa ${run.tenant.slug} ficou ativa`,
      timeout: 60_000,
    })
    .toBe('ACTIVE');

  // O Admin cadastra o Gestor; o Gestor define a senha pelo Convite e cadastra o Operador e a Consultora.
  await admin.post<RegisteredUserResponse>(`/platform/tenants/${tenant.id}/managers`, nameAndEmail(run.manager));
  const manager = await acceptInvitation(playwright, request, run.manager, run.tenant.slug);
  await manager.post<RegisteredUserResponse>('/users', { ...nameAndEmail(run.operator), role: 'OPERATOR' });
  const operator = await acceptInvitation(playwright, request, run.operator, run.tenant.slug);
  await manager.post<RegisteredUserResponse>('/users', { ...nameAndEmail(run.consultant), role: 'CONSULTANT' });
  const consultant = await acceptInvitation(playwright, request, run.consultant, run.tenant.slug);

  await admin.saveState(STATE.admin);
  await manager.saveState(STATE.manager);
  await operator.saveState(STATE.operator);
  await consultant.saveState(STATE.consultant);
  // As senhas desta rodada ficam aqui para os testes das telas de login; o arquivo está fora do git.
  writeFileSync(RUN_FILE, JSON.stringify(run, null, 2));
  await Promise.all([admin.dispose(), manager.dispose(), operator.dispose(), consultant.dispose()]);
});

function nameAndEmail(person: Person) {
  return { name: person.name, email: person.email };
}

/** Define a senha pelo link do Convite e entra na Empresa: o caminho do RF de "definir senha". */
async function acceptInvitation(
  playwright: Parameters<typeof ApiClient.open>[0],
  request: import('@playwright/test').APIRequestContext,
  person: Person,
  slug: string,
): Promise<ApiClient> {
  const token = await passwordToken(request, person.email);
  const client = await ApiClient.open(playwright);
  await client.post('/auth/password-reset/confirm', { token, password: person.password });
  await client.login(person.email, person.password, slug);
  return client;
}
