import { expect, type APIRequestContext } from '@playwright/test';
import { MAILPIT_URL } from './env';

interface MessageSummary {
  ID: string;
  To: { Address: string }[];
}

/** O token do link de senha do último e-mail para este endereço. */
export async function passwordToken(request: APIRequestContext, email: string): Promise<string> {
  const link = await passwordLink(request, email);
  return new URL(link).hash.match(/^#token=([A-Za-z0-9_-]+)$/)![1];
}

/**
 * O link de senha do último e-mail para este endereço, lido na API do Mailpit:
 * `<front-url>/definir-senha#token=...` (Convite) ou `/redefinir-senha#token=...` (EmailSender da API).
 * Com `newerThan`, espera chegar um link diferente desse (o e-mail de um pedido que acabou de ser feito).
 */
export async function passwordLink(request: APIRequestContext, email: string, newerThan?: string): Promise<string> {
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const response = await request.get(`${MAILPIT_URL}/api/v1/search`, { params: { query: `to:"${email}"` } });
        expect(response.ok(), 'a API do Mailpit respondeu').toBe(true);
        const id = ((await response.json()) as { messages: MessageSummary[] }).messages[0]?.ID; // o mais novo primeiro
        if (!id) {
          return undefined;
        }
        const message = (await (await request.get(`${MAILPIT_URL}/api/v1/message/${id}`)).json()) as { Text: string };
        link = message.Text.match(/https?:\/\/\S+#token=[A-Za-z0-9_-]+/)?.[0];
        expect(link, `o e-mail para ${email} tem o link com o token`).toBeTruthy();
        return link === newerThan ? undefined : link;
      },
      { message: `o e-mail para ${email} chegou ao Mailpit`, timeout: 15_000 },
    )
    .toBeTruthy();
  return link!;
}
