import { createHash } from 'node:crypto';
import type { SprintConfig } from '../config/sprints.js';
import type { JiraQuery } from '../config/queries.js';

/** Identidade estável: não depende da posição do bloco na configuração. */
export function sprintBlockId(config: SprintConfig): string {
  const identity = [config.project.trim(), config.sprint.trim(),
    config.sprintsID.map(sprint => sprint.id).sort((a, b) => a - b),
    String(config.currentSprintNumber), String(config.previousSprintNumber),
    config.sprintStart, config.sprintEnd];
  return `block-${createHash('sha256').update(JSON.stringify(identity)).digest('hex').slice(0, 20)}`;
}

export function querySprintConfig(query: JiraQuery, configs: readonly SprintConfig[]): SprintConfig | undefined {
  if (query.sprintConfig) return query.sprintConfig;
  const sprintId = /\bSprint\s*=\s*(\d+)/i.exec(query.jql)?.[1];
  const candidates = configs.filter(config => config.project.trim() === query.project &&
    (!sprintId || config.sprintsID.some(sprint => String(sprint.id) === sprintId)));
  // Exportações antigas só recebem configuração quando a associação é inequívoca.
  return candidates.length === 1 ? candidates[0] : undefined;
}

export function queryBlockId(query: JiraQuery, configs: readonly SprintConfig[]): string {
  if (query.blockId) return query.blockId;
  const config = querySprintConfig(query, configs);
  return config ? sprintBlockId(config) : `legacy:${query.project}`;
}
