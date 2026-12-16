import { ROUTES } from '../routes';

/**
 * O token dos links de senha (RN-05). O e-mail da API manda `<front>/definir-senha#token=...` (o Convite)
 * ou `/redefinir-senha#token=...` (a redefinição). O token vem no fragmento, a parte depois do `#`, que o
 * navegador nunca manda ao servidor: não aparece no log de nenhum proxy nem no `Referer`.
 *
 * Mesmo assim, ele ficaria na barra de endereço, no histórico e em quem olha a tela. Por isso o
 * `captureLinkToken` roda no `main.tsx`, antes do React desenhar qualquer coisa: guarda o token só na
 * memória e o tira da barra com o `history.replaceState`, que troca a URL atual sem criar uma entrada no
 * histórico e sem recarregar a página.
 */
let token: string | null = null;

const LINK_PATHS: readonly string[] = [ROUTES.setPassword, ROUTES.resetPassword];

export function captureLinkToken(): void {
  if (!LINK_PATHS.includes(window.location.pathname) || !window.location.hash) {
    return;
  }
  token = new URLSearchParams(window.location.hash.slice(1)).get('token');
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
}

/** O token lido na abertura da página, ou `null` (um F5 depois de tirá-lo da barra, um link incompleto). */
export function linkToken(): string | null {
  return token;
}

/** Esquece o token depois que a senha foi definida. */
export function forgetLinkToken(): void {
  token = null;
}
