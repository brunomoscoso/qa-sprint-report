import type { ExportData } from '../processors/excelProcessor.js';
import { currentSprintFromJql } from '../utils/sprintReference.js';

export function buildCarriedOverMetrics(data: ExportData) {
  // A JQL da extração prevalece sobre metadados antigos com a ordem invertida.
  const config = currentSprintFromJql(data.query.jql) ?? data.query.carriedOver ?? null;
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
  const groups = new Map<string, { sprint: string; order: number; count: number; points: number; missingPoints: number; keys: string[] }>();
  for (const issue of issues.values()) {
    const previous = [...issue.sprints].flatMap(sprint => {
      if (!config || !sprint.startsWith(`${config.sprintPrefix}_`)) return [];
      const suffix = sprint.slice(config.sprintPrefix.length + 1);
      if (!/^\d+$/.test(suffix)) return [];
      const order = Number(suffix);
      return order < config.currentSprintNumber ? [{ sprint, order }] : [];
    }).sort((a, b) => a.order - b.order)[0];
    const sprint = previous?.sprint ?? 'Sprint anterior por identificar';
    const group = groups.get(sprint) ?? { sprint, order: previous?.order ?? Infinity, count: 0, points: 0, missingPoints: 0, keys: [] };
    group.count++;
    group.points += issue.points ?? 0;
    group.missingPoints += issue.points === null ? 1 : 0;
    group.keys.push(issue.key);
    groups.set(sprint, group);
  }
  const rows = [...groups.values()].sort((a, b) => a.order - b.order);
  return { project: data.query.project, currentSprint: config?.currentSprint ?? null,
    count: issues.size, points: rows.reduce((sum, row) => sum + row.points, 0),
    missingPoints: rows.reduce((sum, row) => sum + row.missingPoints, 0), groups: rows,
  };
}
