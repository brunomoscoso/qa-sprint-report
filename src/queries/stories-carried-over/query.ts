import {
  ConfigurationError,
  validateProjects,
} from '../../utils/validation.utils.js';
import type {
  CarriedOverJqlQuery,
  ProjectConfig,
} from '../../types/query.types.js';

export function buildQuery(project: ProjectConfig): CarriedOverJqlQuery {
  validateProjects([project]);
  const { currentSprintNumber: current, previousSprintNumber: previous } = project;
  if (current === undefined || previous === undefined || !project.sprint)
    throw new ConfigurationError(
      'Configure o número e o prefixo da sprint atual neste projeto.',
    );
  const name = project.project.trim();
  const escapedName = name.replaceAll('\\', '\\\\').replaceAll('"', '\\"');
  const prefix = project.sprint.trim();
  const sprintPair = {
    current: `${prefix}_${current}`,
    previous: `${prefix}_${previous}`,
  };
  const quoteSprint = (sprint: string) =>
    `"${sprint.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
  return {
    id: `stories-carried-over:${encodeURIComponent(name)}:${encodeURIComponent(prefix)}:${current}:${previous}`,
    queryCode: 'stories-carried-over',
    queryName: 'Stories transitadas da sprint anterior',
    type: 'stories-carried-over',
    jql: `project in ("${escapedName}") and sprint in (${quoteSprint(sprintPair.current)}) and sprint in (${quoteSprint(sprintPair.previous)}) and issuetype in (story) and not (summary ~'*Documentação*')`,
    project: { identifier: name, name },
    sprint: null,
    sprintPair,
  };
}
