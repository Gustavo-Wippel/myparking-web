/** Os caminhos das telas. Em português, para nunca colidir com um caminho da API (P1 do plano 004). */
export const ROUTES = {
  login: '/login',
  forgotPassword: '/esqueci-a-senha',
  // Os links dos e-mails da API (INVITE_PATH e RESET_PATH, no front-url do application-dev.yaml)
  setPassword: '/definir-senha',
  resetPassword: '/redefinir-senha',
  tenants: '/empresas',
  // As Vagas livres de cada Unidade: a primeira tela dos Perfis da Empresa (plano 004, T8.2).
  home: '/inicio',
  units: '/unidades',
  team: '/equipe',
  stays: '/estadias',
} as const;

/**
 * As telas de entrada: nelas, um erro fica na própria tela (RN-07). Por isso a senha errada
 * (401 INVALID_CREDENTIALS) não leva ao login de novo.
 */
export const ENTRY_ROUTES: readonly string[] = [
  ROUTES.login,
  ROUTES.forgotPassword,
  ROUTES.setPassword,
  ROUTES.resetPassword,
];

/**
 * Os avisos que o login mostra ao chegar de outra tela, pelo parâmetro `?aviso=`. A URL leva só a chave;
 * o texto fica no código, para ninguém montar um link que escreva o que quiser na tela de login.
 */
export const LOGIN_NOTICE = {
  tenantSuspended: 'empresa-suspensa',
  passwordSet: 'senha-definida',
} as const;

/** A Tabela de preços de uma Unidade, a partir da lista de Unidades. */
export function priceTablePath(unitId: number): string {
  return `${ROUTES.units}/${unitId}/tabela-de-precos`;
}
