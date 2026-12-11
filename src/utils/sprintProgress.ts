import { getSprintPeriod, type SprintDates } from './sprintPeriod.js';

/** Progresso entre as datas civis, sem depender da hora ou das mudanças de horário. */
export function sprintProgress(dates: SprintDates, now = new Date()) {
  const { start, end } = getSprintPeriod(dates);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find(item => item.type === type)!.value;
  const reportDate = `${part('year')}-${part('month')}-${part('day')}`;
  const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
  const durationDays = day(end) - day(start);
  const elapsedDays = Math.max(0, Math.min(durationDays, day(reportDate) - day(start)));
  const percentage = durationDays === 0 ? (reportDate < start ? 0 : 100)
    : Math.round(elapsedDays / durationDays * 100);
  return { start, end, reportDate, durationDays, elapsedDays, percentage };
}
