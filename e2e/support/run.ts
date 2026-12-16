import { readFileSync } from 'node:fs';
import type { RunData } from './data';
import { RUN_FILE } from './env';

/** Os dados da rodada que o setup criou (a Empresa e2e-*, o Gestor e o Operador, com as senhas). */
export function runData(): RunData {
  return JSON.parse(readFileSync(RUN_FILE, 'utf8')) as RunData;
}
