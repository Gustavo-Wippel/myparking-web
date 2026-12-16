import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** O front no dev: o Vite, que repassa à API os caminhos dela (ADR 0017). */
export const FRONT_URL = 'http://localhost:5173';

/** A API do Mailpit, onde chegam os Convites (o docker-compose.yml da API). */
export const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:8025';

/** O repositório da API, de onde vêm o limpar-e2e.sh e, se faltarem as variáveis, as credenciais do Admin. */
export const API_DIR = resolve(process.env.API_DIR ?? '../api');

/** Onde o setup guarda as Sessões e os dados da rodada. Fica fora do git (.gitignore). */
export const AUTH_DIR = 'playwright/.auth';
export const STATE = {
  admin: `${AUTH_DIR}/admin.json`,
  manager: `${AUTH_DIR}/manager.json`,
  operator: `${AUTH_DIR}/operator.json`,
  consultant: `${AUTH_DIR}/consultant.json`,
};
export const RUN_FILE = `${AUTH_DIR}/run.json`;

/**
 * As credenciais do Admin da plataforma (P3 do plano 004): das variáveis ADMIN_EMAIL e ADMIN_PASSWORD, ou,
 * se faltarem, das mesmas chaves no .env da API, como faz o login.sh de lá. Nunca entram neste repositório,
 * e nenhuma mensagem de erro mostra o valor.
 */
export function adminCredentials(): { email: string; password: string } {
  const email = process.env.ADMIN_EMAIL ?? fromApiDotEnv('ADMIN_EMAIL');
  const password = process.env.ADMIN_PASSWORD ?? fromApiDotEnv('ADMIN_PASSWORD');
  if (!email || !password) {
    throw new Error(`Faltam ADMIN_EMAIL e ADMIN_PASSWORD: defina as variáveis ou confira o .env em ${API_DIR}.`);
  }
  return { email, password };
}

function fromApiDotEnv(key: string): string | undefined {
  const file = resolve(API_DIR, '.env');
  if (!existsSync(file)) {
    return undefined;
  }
  const line = readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .find((candidate) => candidate.startsWith(`${key}=`));
  return line?.slice(key.length + 1);
}
