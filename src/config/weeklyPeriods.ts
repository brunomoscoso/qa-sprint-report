import type { WeeklyPeriod } from '../types/query.types.js';

// Períodos de teste preservados de IntegracaoFollowUp/src/config/queries.config.ts.
// null retoma a semana da execução (segunda a sexta, Europe/Lisbon).
export const weeklyTestExecutionsPeriodOverride: Readonly<WeeklyPeriod> | null = {
  start: '2026-10-26', endExclusive: '2026-10-30', timeZone: 'Europe/Lisbon',
};
export const weeklyQuaTestExecutionsPeriodOverride: Readonly<WeeklyPeriod> | null = {
  start: '2026-10-26', endExclusive: '2026-10-29', timeZone: 'Europe/Lisbon',
};
