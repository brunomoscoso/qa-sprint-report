import { sprints } from './sprints.js';
import type { SprintConfig } from './sprints.js';
import { buildQueries } from '../queries/registry.js';

export interface JiraQuery {
  /** Identificador único e seguro para o nome do ficheiro. */
  id: string;
  folder: string;
  project: string;
  blockId?: string;
  sprintConfig?: SprintConfig;
  jql: string;
  enabled: boolean;
  carriedOver?: { currentSprint: string; sprintPrefix: string; currentSprintNumber: number | string };
}

/**
 * As oito famílias ativas ficam em src/queries/, sem os dois downloads duplicados.
 * Os parâmetros dos projetos e sprints ficam em ./sprints.ts.
 */
export function getQueries(): JiraQuery[] {
  return buildQueries(sprints);
}

export function validateQueries(queries: JiraQuery[]): JiraQuery[] {
  const active = queries.filter((query) => query.enabled);
  if (!active.length) throw new Error('Nenhum projeto completo para executar. Preencha os parâmetros de pelo menos um projeto em src/config/sprints.ts.');
  const ids = new Set<string>();
  for (const query of active) {
    const key = `${query.folder}/${query.id}`.toLowerCase();
    if (![query.id, query.folder].every(value => /^[a-z0-9][a-z0-9_-]*$/i.test(value)) || ids.has(key)) {
      throw new Error('Cada query deve ter um id único, apenas com letras, números, _ ou -.');
    }
    if (!query.jql.trim()) throw new Error(`Configure a JQL da query ${query.id} em src/config/queries.ts.`);
    ids.add(key);
  }
  return active;
}
