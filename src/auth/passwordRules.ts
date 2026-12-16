/**
 * As regras da senha que o front confere ao digitar (RN-09 da análise 004): as mesmas do `PasswordPolicy`
 * da API (RN-13 da análise 003, ADR 0016), em expressões regulares Unicode (a flag `u`).
 *
 * A regra das senhas comuns e a do e-mail ficam só na API, que tem a lista; a tela mostra o erro dela
 * no campo. Este arquivo não importa nada, para o teste rodar no Node sem o navegador.
 */

export const MIN_LENGTH = 15;
export const MAX_LENGTH = 64;

/**
 * Como no Java, "especial" é o que não é letra, nem dígito, nem espaço, nem caractere de controle.
 * O `\s` do JavaScript inclui três espaços que o `Character.isWhitespace` do Java não considera espaço
 * (U+00A0, U+2007 e U+202F, os "sem quebra"): para a API eles são especiais, e aqui também.
 */
const SPECIAL = /[   ]|[^\p{L}\p{Nd}\p{White_Space}\p{Cc}]/u;

export interface PasswordRule {
  id: 'length' | 'uppercase' | 'digit' | 'special';
  text: string;
  test: (password: string) => boolean;
}

export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: 'length',
    text: `De ${MIN_LENGTH} a ${MAX_LENGTH} caracteres (espaços e acentos valem)`,
    test: (password) => {
      // Por code point, como o codePointCount do Java: o emoji 😀 é um caractere, embora ocupe dois
      // "char" do UTF-16 (o .length do JavaScript contaria 2). O spread de uma string anda por code point.
      const length = [...password].length;
      return length >= MIN_LENGTH && length <= MAX_LENGTH;
    },
  },
  {
    id: 'uppercase',
    text: 'Pelo menos uma letra maiúscula',
    // \p{Uppercase} (Lu e Other_Uppercase) é exatamente o Character.isUpperCase do Java: "É" conta.
    test: (password) => /\p{Uppercase}/u.test(password),
  },
  {
    id: 'digit',
    text: 'Pelo menos um número',
    // \p{Nd}, o Character.isDigit do Java: só dígitos decimais, de qualquer escrita.
    test: (password) => /\p{Nd}/u.test(password),
  },
  {
    id: 'special',
    text: 'Pelo menos um caractere especial, como ! @ # $ %',
    test: (password) => SPECIAL.test(password),
  },
];

export interface RuleResult {
  rule: PasswordRule;
  ok: boolean;
}

/**
 * Cada regra com o resultado. A senha é normalizada (NFC) antes, como na API: um "é" digitado como
 * "e" mais o acento combinado vira um caractere só, e a contagem bate com a do servidor.
 */
export function checkPassword(password: string): RuleResult[] {
  const normalized = password.normalize('NFC');
  return PASSWORD_RULES.map((rule) => ({ rule, ok: rule.test(normalized) }));
}

/** Se a senha passa em todas as regras que o front confere. */
export function meetsPasswordRules(password: string): boolean {
  return checkPassword(password).every((result) => result.ok);
}
