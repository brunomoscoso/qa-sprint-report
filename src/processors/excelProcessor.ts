import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { JiraQuery } from '../config/queries.js';

export interface IssueRecord {
  key: string;
  fields: Record<string, string>;
  storyPoints: number | null;
  gtrKeys: string[];
}
export interface ExportData {
  file: string;
  query: JiraQuery;
  headers: string[];
  rows: IssueRecord[];
  issues: IssueRecord[];
  warnings: string[];
}
type Workbook = { file: string; sheets: { name: string; rows: string[][] }[]; error?: string };

export function parseIssueRows(rows: string[][]): Omit<ExportData, 'file' | 'query'> {
  const headerIndex = rows.findIndex(row => row.includes('Key') && row.includes('Summary'));
  if (headerIndex < 0) throw new Error('Cabeçalho Key/Summary não encontrado no Excel.');
  const headers = rows[headerIndex]!.map(value => value.trim());
  if (new Set(headers.filter(Boolean)).size !== headers.filter(Boolean).length) throw new Error('Cabeçalhos duplicados no Excel.');
  const warnings: string[] = [];
  const records: IssueRecord[] = [];
  for (const row of rows.slice(headerIndex + 1)) {
    const fields = Object.fromEntries(headers.map((header, index) => [header, row[index]?.trim() ?? '']));
    if (!/^[A-Z][A-Z0-9_]*-\d+$/i.test(fields.Key ?? '')) continue;
    const raw = fields['Story Points'] ?? '';
    const points = raw !== '' && /^\d+(?:[.,]\d+)?$/.test(raw) ? Number(raw.replace(',', '.')) : null;
    records.push({ key: fields.Key!, fields, storyPoints: points,
      gtrKeys: [...new Set((fields.Links ?? '').match(/\bGTR-\d+\b/g) ?? [])] });
  }
  const unique = new Map<string, IssueRecord>();
  for (const record of records) {
    const existing = unique.get(record.key);
    if (existing) {
      if (existing.storyPoints !== record.storyPoints) {
        warnings.push(`${record.key}: Story Points inconsistentes nas linhas exportadas.`);
        existing.storyPoints = null;
      }
      existing.gtrKeys = [...new Set([...existing.gtrKeys, ...record.gtrKeys])];
    } else unique.set(record.key, { ...record, gtrKeys: [...record.gtrKeys] });
  }
  return { headers, rows: records, issues: [...unique.values()], warnings: [...new Set(warnings)] };
}

export async function readExcelExports(directory: string, onIssue?: (message: string) => void): Promise<ExportData[]> {
  const script = fileURLToPath(new URL('../../scripts/read-xlsx.ps1', import.meta.url));
  const { stdout } = await promisify(execFile)('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-File', script, '-Directory', path.resolve(directory),
  ], { windowsHide: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const workbooks = JSON.parse(stdout.replace(/^\uFEFF/, '')) as Workbook[];
  if (!workbooks.length && !onIssue) throw new Error('Não existem ficheiros .xlsx nesta execução. O leitor atual não suporta .xls.');
  const results = await Promise.all(workbooks.map(async book => {
    try {
    if (book.error) throw new Error(book.error);
    const query = JSON.parse(await readFile(path.join(path.dirname(book.file), 'query.json'), 'utf8')) as JiraQuery;
    const sheet = book.sheets.find(sheet => sheet.name === 'Issue Navigator');
    if (!sheet) throw new Error(`Folha Issue Navigator ausente: ${book.file}`);
    return { file: book.file, query, ...parseIssueRows(sheet.rows) };
    } catch (error) {
      if (!onIssue) throw error;
      onIssue(`${path.relative(directory, book.file)}: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  }));
  return results.filter((result): result is ExportData => result !== null);
}
