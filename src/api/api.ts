import axios, { type CreateAxiosDefaults } from 'axios';
import { ENTRY_ROUTES, LOGIN_NOTICE, ROUTES } from '../routes';
import type { FieldViolation, ProblemDetail } from './types';

/**
 * O CSRF visto do front (ADR 0012 da API, modelo double-submit cookie).
 *
 * A API grava um valor aleatório no cookie XSRF-TOKEN, que não é HttpOnly de propósito: o JavaScript da
 * página precisa lê-lo. Em toda requisição, o axios lê esse cookie e copia o valor no header X-XSRF-TOKEN.
 * A API compara os dois. Um site malicioso consegue fazer o navegador mandar o cookie, mas não consegue
 * lê-lo (same-origin policy) para montar o header: a requisição forjada chega sem ele e leva 403.
 *
 * O axios já faria isso sozinho, com estes mesmos nomes (são os padrões dele e do Spring). Eles ficam
 * escritos aqui para o CSRF não ficar escondido.
 */
const CSRF: CreateAxiosDefaults = {
  // O nome do cookie que o CookieCsrfTokenRepository do Spring grava.
  xsrfCookieName: 'XSRF-TOKEN',
  // O header que o csrf.spa() do Spring confere.
  xsrfHeaderName: 'X-XSRF-TOKEN',
  // undefined: o header só vai para a mesma origem das telas. Com true, iria para qualquer host, e o
  // valor do cookie vazaria para outro site (a falha do CVE-2023-45857, corrigida no axios 1.6.0).
  withXSRFToken: undefined,
};

/**
 * Sem baseURL: toda chamada vai para a mesma origem das telas (a 5173 no dev), e o proxy do Vite
 * repassa os caminhos da API para o Spring Boot (ADR 0017). O cookie da Sessão é HttpOnly: o navegador o
 * manda sozinho, e o código do front nunca o vê nem o guarda.
 */
const settings: CreateAxiosDefaults = { ...CSRF, timeout: 15_000 };

/** O cliente que as telas usam: com os interceptors da RN-07. */
export const api = axios.create(settings);

/** Sem os interceptors: só para o logout da RN-07, que não pode cair de novo no interceptor. */
const plain = axios.create(settings);

/** Um erro da API pronto para a tela: a mensagem, o `code` para decidir e o `requestId` para o log. */
export class ApiError extends Error {
  /** 0 quando não houve resposta (a API fora do ar, a rede ou o tempo esgotado). */
  readonly status: number;
  /** O `code` do ProblemDetail. Decida por ele, e não só pelo status: dois 403 podem pedir reações diferentes. */
  readonly code: string;
  /** O id da requisição no log da API; nulo quando a resposta não veio dela. */
  readonly requestId: string | null;
  readonly fieldErrors: FieldViolation[];

  constructor(status: number, code: string, message: string, requestId: string | null, fieldErrors: FieldViolation[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.fieldErrors = fieldErrors;
  }

  /** A mensagem da API para um campo do formulário, se houver. */
  fieldError(field: string): string | undefined {
    return this.fieldErrors.find((violation) => violation.field === field)?.message;
  }
}

/** Converte qualquer erro de uma chamada num `ApiError`. As telas usam no `catch`. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  if (axios.isAxiosError(error)) {
    const response = error.response;
    if (!response) {
      return new ApiError(0, 'NETWORK_ERROR', 'Não foi possível falar com a API. Confira se ela está no ar.', null);
    }
    if (isProblemDetail(response.data)) {
      const problem = response.data;
      return new ApiError(
        response.status,
        problem.code ?? `HTTP_${response.status}`,
        problem.detail ?? problem.title ?? 'A API recusou a requisição.',
        problem.requestId ?? null,
        problem.errors ?? [],
      );
    }
    // Uma resposta que não é da API, por exemplo o proxy do Vite com a API desligada.
    return new ApiError(response.status, `HTTP_${response.status}`, 'A API respondeu com um erro inesperado.', null);
  }
  return new ApiError(0, 'UNEXPECTED', 'Algo deu errado no navegador.', null);
}

function isProblemDetail(data: unknown): data is ProblemDetail {
  return typeof data === 'object' && data !== null && typeof (data as ProblemDetail).status === 'number';
}

/**
 * A RN-07 da análise 004: como o front reage a um erro, decidido pelo `code` do ProblemDetail.
 *
 * - 401 numa tela logada: a Sessão acabou (venceu, foi encerrada ou nunca existiu). Vai para o login.
 * - 403 TENANT_SUSPENDED: a Empresa foi suspensa com a pessoa logada. Encerra a Sessão na API e vai
 *   para o login com o aviso. O POST /auth/logout funciona com a Empresa suspensa, porque o /auth fica
 *   fora do filtro da Empresa.
 * - Qualquer outro erro, inclusive outro 403: segue para a tela, que mostra a mensagem e o requestId, e a
 *   pessoa continua logada.
 * - Nas telas de entrada (login, senhas), todo erro fica na própria tela: a senha errada (401
 *   INVALID_CREDENTIALS) não pode levar ao login de novo.
 */
api.interceptors.response.use(undefined, async (error: unknown) => {
  const apiError = toApiError(error);
  if (!onEntryScreen()) {
    if (apiError.status === 401) {
      return leaveTo(ROUTES.login);
    }
    if (apiError.status === 403 && apiError.code === 'TENANT_SUSPENDED') {
      // Sem o interceptor: um 401 aqui não pode disparar outro logout. Se falhar, vai para o login mesmo
      // assim: a Empresa suspensa já recusa toda chamada.
      await plain.post('/auth/logout').catch(() => undefined);
      return leaveTo(`${ROUTES.login}?aviso=${LOGIN_NOTICE.tenantSuspended}`);
    }
  }
  throw apiError;
});

function onEntryScreen(): boolean {
  return ENTRY_ROUTES.includes(window.location.pathname);
}

/**
 * Sai da tela com uma navegação completa, e não pelo React Router: a página recarrega e nenhum dado da
 * Sessão que acabou fica na memória. A promessa nunca termina, para a tela não mostrar um erro enquanto
 * a página troca.
 */
function leaveTo(url: string): Promise<never> {
  window.location.replace(url);
  return new Promise<never>(() => undefined);
}
