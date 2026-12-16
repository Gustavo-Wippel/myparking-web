import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { checkPassword, meetsPasswordRules } from './passwordRules.ts';

/**
 * As regras do front contra os casos do PasswordPolicyTest da API. Roda no Node, sem navegador e sem
 * biblioteca de teste: `npm test` (o node:test e a remoção de tipos do Node 22.18 em diante).
 */
function missing(password: string): string[] {
  return checkPassword(password)
    .filter((result) => !result.ok)
    .map((result) => result.rule.id);
}

describe('as regras da senha', () => {
  test('uma senha boa passa em todas', () => {
    assert.deepEqual(missing('Estacionamento#2026'), []);
    assert.equal(meetsPasswordRules('Estacionamento#2026'), true);
  });

  test('"Senh@Curta1" falha só no tamanho', () => {
    assert.deepEqual(missing('Senh@Curta1'), ['length']);
    assert.equal(meetsPasswordRules('Senh@Curta1'), false);
  });

  test('a senha vazia mostra todas as regras', () => {
    assert.deepEqual(missing(''), ['length', 'uppercase', 'digit', 'special']);
  });

  test('o tamanho vai de 15 a 64', () => {
    assert.deepEqual(missing(`A1!${'a'.repeat(11)}`), ['length']); // 14
    assert.deepEqual(missing(`A1!${'a'.repeat(12)}`), []); // 15
    assert.deepEqual(missing(`A1!${'a'.repeat(61)}`), []); // 64
    assert.deepEqual(missing(`A1!${'a'.repeat(62)}`), ['length']); // 65
  });

  test('o emoji conta como um caractere, como o codePointCount do Java', () => {
    const password = `A1!${'a'.repeat(60)}😀`; // 64 code points, 65 unidades UTF-16
    assert.equal(password.length, 65);
    assert.deepEqual(missing(password), []);
  });

  test('o acento combinado vira um caractere só (NFC), como na API', () => {
    const decomposed = `A1!${'a'.repeat(60)}é`; // 65 code points antes do NFC, 64 depois
    assert.deepEqual(missing(decomposed), []);
  });

  test('a maiúscula acentuada conta', () => {
    assert.deepEqual(missing('Éstacionamento#2026'), []); // a única maiúscula é o "É"
  });

  test('o dígito de outra escrita conta, como o Character.isDigit', () => {
    assert.deepEqual(missing('Estacionamento#٢'), []); // o 2 árabe-índico
  });

  test('o espaço comum não é especial; o espaço sem quebra é, como no Java', () => {
    assert.deepEqual(missing('Estacionamento 2026'), ['special']);
    assert.deepEqual(missing('Estacionamento 2026'), []);
    assert.deepEqual(missing('Estacionamento\t2026'), ['special']);
  });

  test('o emoji é especial', () => {
    assert.deepEqual(missing('Estacionamento😀2026'), []);
  });
});
