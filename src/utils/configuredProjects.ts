import type { SprintConfig } from '../config/sprints.js';
import { getSprintPeriod } from './sprintPeriod.js';
import { ConfigurationError, validateProjects } from './validation.utils.js';

/** Só ativa projetos com todos os parâmetros válidos. */
export function configuredProjects(projects: readonly unknown[]): SprintConfig[] {
  return projects.filter((value): value is SprintConfig => {
    if (!value || typeof value !== 'object') return false;
    const project = value as Partial<SprintConfig>;
    if (typeof project.project !== 'string' || !project.project.trim() ||
      typeof project.sprint !== 'string' || !project.sprint.trim() ||
      !Array.isArray(project.sprintsID) || !project.sprintsID.length || project.currentSprintNumber === undefined ||
      project.previousSprintNumber === undefined || !project.sprintStart || !project.sprintEnd) return false;
    try {
      validateProjects([project]);
      getSprintPeriod(project as SprintConfig);
      return true;
    } catch (error) {
      if (error instanceof ConfigurationError) return false;
      throw error;
    }
  });
}
