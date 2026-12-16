import { randomBytes, randomInt } from 'node:crypto';

/**
 * Os dados de uma rodada. Tudo leva a marca do teste, a única coisa que o limpar-e2e.sh apaga (D11):
 * o slug começa com e2e- e os e-mails terminam em @e2e.test (um domínio reservado, que nunca recebe e-mail).
 */
export interface RunData {
  tenant: { slug: string; name: string; cnpj: string };
  manager: Person;
  operator: Person;
  consultant: Person;
}

export interface Person {
  name: string;
  email: string;
  /** Uma senha aleatória desta rodada; as pessoas são apagadas no fim. */
  password: string;
}

export function newRun(): RunData {
  // e2e-20261215-094512-k3: a data e a hora dizem quando a rodada rodou; o sufixo evita colisão no mesmo segundo.
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const id = `${stamp.slice(0, 8)}-${stamp.slice(8)}-${randomBytes(2).toString('hex')}`;
  return {
    tenant: { slug: `e2e-${id}`, name: `E2E ${id}`, cnpj: randomCnpj() },
    manager: { name: 'Gestora E2E', email: `gestora-${id}@e2e.test`, password: randomPassword() },
    operator: { name: 'Operador E2E', email: `operador-${id}@e2e.test`, password: randomPassword() },
    consultant: { name: 'Consultora E2E', email: `consultora-${id}@e2e.test`, password: randomPassword() },
  };
}

/** Atende o PasswordPolicy da API: de 15 a 64 caracteres, com maiúscula, minúscula, número e especial. */
function randomPassword(): string {
  return `${randomBytes(18).toString('base64url')}Aa1!`;
}

/** Um CNPJ numérico com os dígitos verificadores certos, para o @Cnpj da API aceitar. */
export function randomCnpj(): string {
  const base = Array.from({ length: 12 }, () => randomInt(10));
  base[0] = 1 + randomInt(9); // nunca todos iguais (o validador recusa 00000000000000 e parecidos)
  const digit = (numbers: number[]) => {
    const weights = numbers.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const rest = numbers.reduce((sum, n, i) => sum + n * weights[i], 0) % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  const first = digit(base);
  const second = digit([...base, first]);
  return [...base, first, second].join('');
}
