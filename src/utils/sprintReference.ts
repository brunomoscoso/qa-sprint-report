/** A sprint atual é a de maior número entre os filtros da JQL guardada. */
export function currentSprintFromJql(jql: string) {
  const candidates = [...jql.matchAll(/\bsprint\s+in\s*\(\s*"((?:\\.|[^"\\])*)"\s*\)/gi)].flatMap(match => {
    const name = match[1]!.replace(/\\(["\\])/g, '$1');
    const parts = /^(.*)_(\d+)$/.exec(name);
    if (!parts) return [];
    return [{ currentSprint: name, sprintPrefix: parts[1]!, currentSprintNumber: Number(parts[2]) }];
  });
  return candidates.sort((a, b) => b.currentSprintNumber - a.currentSprintNumber)[0] ?? null;
}
import type { ExportData } from '../processors/excelProcessor.js';

/** Compara o sufixo numérico, incluindo células com várias sprints. */
export function currentSprintFromCells(cells: string[], prefix?: string) {
  const candidates = cells.flatMap(cell => cell.split(/[,;\r\n]+/)).flatMap(value => {
    const name = value.trim();
    const parts = /^(.*)_(\d+)$/.exec(name);
    if (!parts || (prefix !== undefined && parts[1] !== prefix.trim())) return [];
    const number = Number(parts[2]);
    if (!Number.isSafeInteger(number) || number <= 0) return [];
    return [{ currentSprint: name, sprintPrefix: parts[1]!, currentSprintNumber: number }];
  });
  return candidates.sort((a, b) => b.currentSprintNumber - a.currentSprintNumber)[0] ?? null;
}

export function currentSprintFromExports(exports: ExportData[], project: string, prefix: string) {
  return currentSprintFromCells(exports.filter(data => data.query.project === project.trim() &&
    data.query.folder === 'stories-in-scope-qa').flatMap(data => data.rows.map(row => row.fields.Sprint ?? '')), prefix);
}

