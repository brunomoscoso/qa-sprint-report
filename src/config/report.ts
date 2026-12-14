import { dashboards } from './sprints.js';

/** Datas e regras de negócio que não estão disponíveis nos Excel exportados. */
export const reportSettings = {
  dashboards,
  weeklyPeriod: null as { start: string; end: string } | null, // YYYY-MM-DD; null usa segunda a sexta da semana atual em Lisboa.
  deliveryDate: null as string | null, // YYYY-MM-DD; null mostra «Por definir».
  sprintStart: null as string | null,
  sprintEnd: null as string | null,
  taskTest: null as number | null,
};
