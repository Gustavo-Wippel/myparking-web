import type { APIRequestContext, APIResponse, PlaywrightWorkerArgs } from '@playwright/test';
import { isTenantChoice, type LoginResponse, type ProblemDetail, type SessionResponse } from '../../src/api/types';
import { FRONT_URL } from './env';

/**
 * Uma pessoa falando com a API pela mesma origem das telas (a 5173, pelo proxy do Vite), com o próprio
 * pote de cookies. É o que o navegador faria: o setup monta os dados por aqui, mais rápido que pelas telas,
 * e guarda os cookies como a Sessão que os testes abrem no navegador (storage state).
 */
export class ApiClient {
  private constructor(readonly request: APIRequestContext) {}

  /**
   * Sempre sem cookies. Dentro de um teste, o `newContext` herda o `storageState` do `test.use`, e um login
   * com o cookie de outra Sessão encerra essa Sessão (RN-06 da análise 003: o login novo no mesmo navegador
   * substitui o anterior). Sem isto, o cliente derrubaria a Sessão que o próprio teste usa no navegador.
   */
  static async open(playwright: PlaywrightWorkerArgs['playwright']): Promise<ApiClient> {
    return new ApiClient(
      await playwright.request.newContext({ baseURL: FRONT_URL, storageState: { cookies: [], origins: [] } }),
    );
  }

  /**
   * Entra numa Empresa pelo slug, ou na Sessão "Plataforma" com `null` (só o Admin). Com uma opção só, o
   * primeiro passo já abre a Sessão; com várias, devolve o tíquete para a escolha (RN-06 da análise 003).
   */
  async login(email: string, password: string, tenant: string | null): Promise<SessionResponse> {
    const first = await this.send<LoginResponse>('POST', '/auth/login', { email, password });
    const session = isTenantChoice(first)
      ? await this.send<SessionResponse>('POST', '/auth/login/tenant', { ticket: first.ticket, tenant })
      : first;
    if ((session.tenant ?? null) !== tenant) {
      throw new Error(`O login abriu a Sessão em ${session.tenant ?? 'Plataforma'}, e não em ${tenant ?? 'Plataforma'}.`);
    }
    return session;
  }

  get<T>(path: string): Promise<T> {
    return this.send<T>('GET', path);
  }

  post<T>(path: string, data?: unknown): Promise<T> {
    return this.send<T>('POST', path, data);
  }

  put<T>(path: string, data?: unknown): Promise<T> {
    return this.send<T>('PUT', path, data);
  }

  /** Guarda os cookies (a Sessão e o XSRF-TOKEN) para um teste abrir o navegador já logado. */
  async saveState(path: string): Promise<void> {
    await this.request.storageState({ path });
  }

  async dispose(): Promise<void> {
    await this.request.dispose();
  }

  /**
   * Faz a chamada com o X-XSRF-TOKEN, como o api.ts das telas (ADR 0012): o APIRequestContext guarda os
   * cookies, mas não copia o cookie no header sozinho, como o axios faz.
   */
  private async send<T>(method: string, path: string, data?: unknown): Promise<T> {
    const xsrf = (await this.request.storageState()).cookies.find((cookie) => cookie.name === 'XSRF-TOKEN')?.value;
    const response = await this.request.fetch(path, {
      method,
      data,
      headers: xsrf ? { 'X-XSRF-TOKEN': xsrf } : {},
    });
    if (!response.ok()) {
      throw new Error(`${method} ${path}: ${await describe(response)}`);
    }
    return response.status() === 204 ? (undefined as T) : ((await response.json()) as T);
  }
}

/** O status, o code e o requestId do erro, para achar a requisição no log da API. Nunca o corpo enviado. */
async function describe(response: APIResponse): Promise<string> {
  try {
    const problem = (await response.json()) as ProblemDetail;
    // Só os nomes dos campos recusados: a mensagem pode repetir o valor enviado.
    const fields = problem.errors?.map((violation) => violation.field).join(', ');
    return `${response.status()} ${problem.code ?? ''} ${problem.detail ?? ''}${fields ? ` campos=[${fields}]` : ''} (requestId ${problem.requestId ?? '?'})`;
  } catch {
    return `${response.status()} (a resposta não veio da API; ela está no ar?)`;
  }
}
