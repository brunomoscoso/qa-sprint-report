/** Ordena identificadores por texto e segmentos numericos (9 antes de 10). */
export function compareSprintIdentifiers(a: string | number, b: string | number): number {
  return String(a).localeCompare(String(b), 'en', { numeric: true });
}
