/** O CNPJ como a API guarda (14 caracteres, sem pontuação) no formato de leitura: 11.222.333/0001-81. */
export function formatCnpj(cnpj: string): string {
  return /^[0-9A-Z]{14}$/.test(cnpj)
    ? `${cnpj.slice(0, 2)}.${cnpj.slice(2, 5)}.${cnpj.slice(5, 8)}/${cnpj.slice(8, 12)}-${cnpj.slice(12)}`
    : cnpj;
}

/**
 * O CNPJ digitado no formato que a API exige: sem pontuação e com letras maiúsculas (o CNPJ alfanumérico).
 * A API não conserta a entrada (CreateTenantRequest); quem ajuda quem digita é a tela.
 */
export function canonicalCnpj(typed: string): string {
  return typed.replace(/[.\-/\s]/g, '').toUpperCase();
}

/**
 * A API manda instantes em UTC (ISO-8601, com o "Z"); a tela converte para o fuso do navegador, que é o
 * de quem está olhando. Sem `timeZone`, o `Intl` usa o fuso do sistema.
 */
const DATE = new Intl.DateTimeFormat('pt-BR');

/** Um instante da API como data no fuso do navegador: 15/12/2026. */
export function formatDate(instant: string): string {
  return DATE.format(new Date(instant));
}

const DATE_TIME = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** Um instante da API como data e hora no fuso do navegador: 15/12/2026, 14:32. */
export function formatDateTime(instant: string): string {
  return DATE_TIME.format(new Date(instant));
}

/**
 * O `Intl.NumberFormat` com a moeda: "R$ 12,00", com a vírgula, o ponto de milhar e duas casas. O espaço
 * depois do "R$" é um espaço sem quebra (U+00A0), para o valor nunca quebrar de linha.
 */
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatMoney(value: number): string {
  return BRL.format(value);
}

/** Um valor da API no formato do campo de digitação: 12 → "12,00". */
export function moneyInput(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

/** O que o campo aceita: de 0 a 9999, com até duas casas depois da vírgula (o @Digits(4, 2) da API). */
const MONEY_TYPED = /^\d{1,4}(,\d{1,2})?$/;

/**
 * "12,5" → 12.5, ou `null` se não é um valor. O número vai no JSON, e a API o lê direto num BigDecimal:
 * um número com até duas casas sai do JavaScript com a menor representação exata ("10.1"), então nenhum
 * centavo se perde no caminho.
 */
export function parseMoney(typed: string): number | null {
  const text = typed.trim();
  return MONEY_TYPED.test(text) ? Number(text.replace(',', '.')) : null;
}

const TIME = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short' });

/** Como no design: "Hoje, 08:12" para um instante de hoje (no fuso do navegador); senão, data e hora. */
export function formatMoment(instant: string): string {
  const date = new Date(instant);
  return date.toDateString() === new Date().toDateString() ? `Hoje, ${TIME.format(date)}` : DATE_TIME.format(date);
}

/** A permanência entre dois instantes: "15 min", "3 h 05 min". */
export function formatDuration(from: string, to: string | Date = new Date()): string {
  const minutes = Math.max(0, Math.floor((new Date(to).getTime() - new Date(from).getTime()) / 60_000));
  const hours = Math.floor(minutes / 60);
  return hours === 0 ? `${minutes} min` : `${hours} h ${String(minutes % 60).padStart(2, '0')} min`;
}
