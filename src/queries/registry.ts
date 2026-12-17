import { sprintBlockId } from '../utils/sprintBlock.js';
import { createHash } from 'node:crypto';
import type { JiraQuery } from '../config/queries.js';
import { configuredProjects } from '../utils/configuredProjects.js';
import { validateProjects } from '../utils/validation.utils.js';
import { buildJql as inScope } from './stories-in-scope-qa/query.js';
import { buildJql as percent } from './stories-percent-story-points/query.js';
import { buildJql as withTests } from './stories-with-tests/query.js';
import { buildJql as withoutTests } from './stories-without-tests/query.js';
import { buildJql as production } from './stories-ready-for-production/query.js';
import { buildQuery as carriedOver } from './stories-carried-over/query.js';
import { buildQuery as dev } from './weekly-test-executions-dev/query.js';
import { buildQuery as qua } from './weekly-test-executions-qua/query.js';

const sprintModules = [
  ['stories-in-scope-qa', inScope],
  ['stories-percent-story-points', percent],
  ['stories-with-tests', withTests],
  ['stories-without-tests', withoutTests],
  ['stories-ready-for-production', production],
] as const;

export function buildQueries(configs: readonly unknown[]): JiraQuery[] {
  const projects = configuredProjects(configs);
  validateProjects(projects);
  return projects.flatMap(project => {
    const name = project.project.trim();
    const blockId = sprintBlockId(project);
    const make = (folder: string, scope: string, jql: string): JiraQuery => ({
      // Tamanho fixo evita repetir nomes e períodos longos na pasta e no ficheiro.
      // O mesmo âmbito mantém o ID entre famílias para associar as métricas.
      id: `q-${createHash('sha256').update(JSON.stringify([blockId, scope])).digest('hex').slice(0, 24)}`,
      folder, project: name, blockId, sprintConfig: project, jql, enabled: true,
    });
    const queries = project.sprintsID.flatMap(sprint => sprintModules.map(([folder, build]) =>
      make(folder, `sprint-${sprint.id}`, build(name, sprint.id)),
    ));
    for (const [folder, build] of [
      ['weekly-test-executions-dev', dev], ['weekly-test-executions-qua', qua],
    ] as const) {
      const { jql, period } = build(name, project);
      queries.push(make(folder, `${period.start}_${period.endExclusive}`, jql));
    }
    const carried = carriedOver({ ...project, sprintsID: [...project.sprintsID] });
    queries.push({ ...make('stories-carried-over', `${project.currentSprintNumber}-${project.previousSprintNumber}`, carried.jql),
      carriedOver: { currentSprint: carried.sprintPair.current, sprintPrefix: project.sprint.trim(), currentSprintNumber: project.currentSprintNumber },
    });
    return queries;
  });
}
