import type { WeeklyPeriod } from '../../types/query.types.js';
import { weeklyQuaTestExecutionsPeriodOverride } from '../../config/weeklyPeriods.js';
import { validateProjects } from '../../utils/validation.utils.js';

export function getWeeklyPeriod(now: Date = new Date()): WeeklyPeriod {
  if (!Number.isFinite(now.getTime()))
    throw new Error('Data de execução inválida.');
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Lisbon',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((item) => item.type === type)!.value);
  // UTC apenas para aritmética de datas civis, sem depender do fuso do computador.
  const today = new Date(
    Date.UTC(part('year'), part('month') - 1, part('day')),
  );
  const monday = new Date(today);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const saturday = new Date(monday);
  saturday.setUTCDate(saturday.getUTCDate() + 5);
  return {
    start: monday.toISOString().slice(0, 10),
    endExclusive: saturday.toISOString().slice(0, 10),
    timeZone: 'Europe/Lisbon',
  };
}

export function buildQuery(
  projectName: string,
  now: Date = new Date(),
  periodOverride: Readonly<WeeklyPeriod> | null = weeklyQuaTestExecutionsPeriodOverride,
): { jql: string; period: WeeklyPeriod } {
  validateProjects([{ project: projectName, sprintsID: [] }]);
  const project = projectName
    .trim()
    .replaceAll('\\', '\\\\')
    .replaceAll('"', '\\"');
  const period = { ...(periodOverride ?? getWeeklyPeriod(now)) };
  return {
    jql: `project = "${project}" AND issuetype = "Test Execution" AND resolution != Cancelled AND resolutiondate >= ${period.start} AND resolutiondate < ${period.endExclusive} AND summary ~ QUA`,
    period,
  };
}
