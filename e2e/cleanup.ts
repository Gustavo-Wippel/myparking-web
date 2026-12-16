import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test as teardown } from '@playwright/test';
import { API_DIR } from './support/env';

/**
 * O teardown do setup: roda depois de todos os testes, mesmo quando algum falha, e apaga do dev tudo o
 * que leva a marca e2e (D11), pelo script da API. Ele recusa um Docker remoto e confere cada nome antes
 * do DROP.
 */
teardown('apaga os dados e2e do dev', () => {
  const script = resolve(API_DIR, 'docs/scripts/limpar-e2e.sh');
  if (!existsSync(script)) {
    throw new Error(`Não achei o ${script}. Aponte API_DIR para o repositório da API.`);
  }
  const result = spawnSync(bash(), [script], { cwd: API_DIR, stdio: 'inherit' });
  if (result.status !== 0) {
    throw new Error(`O limpar-e2e.sh terminou com o código ${result.status ?? result.error?.message}.`);
  }
});

/**
 * No Windows, o Bash do Git, e não o do WSL: o C:\Windows\System32\bash.exe rodaria o script no Linux do
 * WSL, que não fala com o Docker desta máquina do mesmo jeito.
 */
function bash(): string {
  const gitBash = 'C:\\Program Files\\Git\\bin\\bash.exe';
  if (process.platform === 'win32' && existsSync(gitBash)) {
    return gitBash;
  }
  return 'bash';
}
