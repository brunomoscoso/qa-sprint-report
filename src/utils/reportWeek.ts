/** Semana civil em Lisboa; o fim de semana mantém a segunda/sexta da mesma semana. */
export function reportWeek(manual: { start: string; end: string } | null, now = new Date()) {
  if (manual) {
    for (const value of [manual.start, manual.end]) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(`${value}T00:00:00Z`)) ||
        new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) {
        throw new Error('Configure weeklyPeriod com datas válidas no formato YYYY-MM-DD.');
      }
    }
    if (manual.end < manual.start) throw new Error('weeklyPeriod: a data final deve ser igual ou posterior à inicial.');
    return { ...manual };
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find(item => item.type === type)!.value;
  const monday = new Date(`${part('year')}-${part('month')}-${part('day')}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  const friday = new Date(monday);
  friday.setUTCDate(friday.getUTCDate() + 4);
  return { start: monday.toISOString().slice(0, 10), end: friday.toISOString().slice(0, 10) };
}

export const reportDate = (date: string) => date.split('-').reverse().join('/');
