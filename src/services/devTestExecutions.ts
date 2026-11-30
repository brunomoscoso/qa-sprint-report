// Compatibilidade com os consumidores do fluxo DEV.
export { weeklyLinkedKeys as devLinkedKeys, visitWeeklyExecutionKeys as visitDevExecutionKeys } from './weeklyTestExecutions.js';
export type { WeeklyStoryVisit as DevStoryVisit } from './weeklyTestExecutions.js';
import { visitWeeklyTestExecutions } from './weeklyTestExecutions.js';
import type { Page } from 'playwright';
import type { Settings } from '../config/environment.js';
export const visitDevTestExecutions = (page: Page, file: string, settings: Settings) =>
  visitWeeklyTestExecutions(page, file, settings, 'dev');
