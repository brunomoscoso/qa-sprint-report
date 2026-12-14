import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { JiraQuery } from '../config/queries.js';
import type { ExportData } from '../processors/excelProcessor.js';

const manifestName = 'report-sources.json';
const identity = (query: JiraQuery) => JSON.stringify([query.project, query.folder, query.id, query.jql]);

export async function readReportSources(directory: string, configured: JiraQuery[]): Promise<JiraQuery[]> {
  try {
    const saved: unknown = JSON.parse(await readFile(path.join(directory, manifestName), 'utf8'));
    if (!Array.isArray(saved) || !saved.every(query => query &&
      ['project', 'folder', 'id', 'jql'].every(key => typeof query[key] === 'string'))) {
      throw new Error('Manifesto de fontes do relatório inválido. Execute novamente a extração.');
    }
    const allowed = new Set((saved as JiraQuery[]).map(identity));
    return configured.filter(query => allowed.has(identity(query)));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return configured;
    throw error;
  }
}

export async function writeReportSources(directory: string, queries: JiraQuery[]): Promise<void> {
  await writeFile(path.join(directory, manifestName), JSON.stringify(queries, null, 2), 'utf8');
}

export function selectReportExports(exports: ExportData[], queries: JiraQuery[], warn: (message: string) => void): ExportData[] {
  return queries.flatMap(query => {
    const matches = exports.filter(data => identity(data.query) === identity(query));
    if (matches.length <= 1) return matches;
    // Prefere o destino da automação a cópias de Excel na mesma árvore.
    const canonical = matches.filter(data => path.basename(data.file) === `${query.id}.xlsx` &&
      path.basename(path.dirname(data.file)) === query.id &&
      path.basename(path.dirname(path.dirname(data.file))) === query.folder);
    if (canonical.length === 1) return canonical;
    warn(`${query.project} | ${query.folder}: exportações duplicadas sem uma fonte única; consulta omitida. Execute novamente a extração.`);
    return [];
  });
}
