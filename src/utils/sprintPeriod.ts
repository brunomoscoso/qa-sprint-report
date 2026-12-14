import { ConfigurationError } from './validation.utils.js';

export interface SprintDates {
  readonly sprintStart: string;
  readonly sprintEnd: string;
}

/** Datas configuradas; endExclusive mantém a compatibilidade dos identificadores das exportações. */
export function getSprintPeriod(dates: SprintDates) {
  for (const [field, value] of Object.entries(dates)) {
    if (!['sprintStart', 'sprintEnd'].includes(field)) continue;
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(`${value}T00:00:00Z`)) ||
      new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) {
      throw new ConfigurationError(`Configure ${field} com uma data válida no formato YYYY-MM-DD em sprints.ts.`);
    }
  }
  if (!dates.sprintStart || !dates.sprintEnd || dates.sprintEnd < dates.sprintStart) {
    throw new ConfigurationError('Configure as datas da sprint: a data final deve ser igual ou posterior à inicial.');
  }
  const nextDay = new Date(`${dates.sprintEnd}T00:00:00Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const endExclusive = nextDay.toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endExclusive)) {
    throw new ConfigurationError('A data final da sprint excede o intervalo suportado.');
  }
  return { start: dates.sprintStart, end: dates.sprintEnd, endExclusive, timeZone: 'Europe/Lisbon' as const };
}
