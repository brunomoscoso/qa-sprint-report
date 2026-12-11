import type { ExportData } from '../processors/excelProcessor.js';
import { currentSprintFromJql } from '../utils/sprintReference.js';
import { compareSprintIdentifiers } from '../utils/sprintIdentifier.js';

export function buildCarriedOverMetrics(data: ExportData) {
  // Os metadados guardam a sprint atual preenchida manualmente.
  const config = data.query.carriedOver ?? currentSprintFromJql(data.query.jql) ?? null;
  const issues = new Map<string, { key: string; points: number | null; sprints: Set<string> }>();
  for (const row of data.rows) {
    const type = row.fields.T?.trim().toLowerCase();
    if (type && type !== 'story') continue;
    const key = row.key.toUpperCase();
    const issue = issues.get(key) ?? { key, points: row.storyPoints, sprints: new Set<string>() };
    if (issue.points !== row.storyPoints) issue.points = null;
    for (const sprint of (row.fields.Sprint ?? '').split(/[,;\r\n]+/).map(value => value.trim()).filter(Boolean)) {
      issue.sprints.add(sprint);
    }
    issues.set(key, issue);
  }
  const groups = new Map<string, { sprint: string; order: string | null; count: number; points: number; missingPoints: number; keys: string[] }>();
  for (const issue of issues.values()) {
    const previous = [...issue.sprints].flatMap(sprint => {
      if (!config || !sprint.startsWith(`${config.sprintPrefix}_`)) return [];
      const suffix = sprint.slice(config.sprintPrefix.length + 1);
      if (!/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/i.test(suffix)) return [];
      return compareSprintIdentifiers(suffix, config.currentSprintNumber) < 0 ? [{ sprint, order: suffix }] : [];
    }).sort((a, b) => compareSprintIdentifiers(a.order, b.order))[0];
    const sprint = previous?.sprint ?? 'Sprint anterior por identificar';
    const group = groups.get(sprint) ?? { sprint, order: previous?.order ?? null, count: 0, points: 0, missingPoints: 0, keys: [] };
    group.count++;
    group.points += issue.points ?? 0;
    group.missingPoints += issue.points === null ? 1 : 0;
    group.keys.push(issue.key);
    groups.set(sprint, group);
  }
  const rows = [...groups.values()].sort((a, b) => a.order === null ? (b.order === null ? 0 : 1)
    : b.order === null ? -1 : compareSprintIdentifiers(a.order, b.order));
  return { project: data.query.project, currentSprint: config?.currentSprint ?? null,
    count: issues.size, points: rows.reduce((sum, row) => sum + row.points, 0),
    missingPoints: rows.reduce((sum, row) => sum + row.missingPoints, 0), groups: rows,
  };
}
