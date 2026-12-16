/** O texto para comparar numa busca: sem acentos e em minúsculas ("Ágape" e "agape" se acham). */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
