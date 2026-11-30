import { readFile } from 'node:fs/promises';
import { parse } from 'csv-parse/sync';

export interface CsvData {
  /** Preserva cabeçalhos repetidos e a ordem original, sem inferir campos Xray. */
  headers: string[];
  rows: string[][];
}

export function parseCsv(content: string, delimiter = ','): CsvData {
  if (!content.trim()) throw new Error('CSV vazio ou sem cabeçalho.');
  if (/^\s*(?:<!doctype\s+html|<html\b)/i.test(content.replace(/^\uFEFF/, ''))) {
    throw new Error('O ficheiro contém HTML em vez de CSV; verifique a sessão e a exportação.');
  }
  const records = parse(content, {
    bom: true,
    delimiter,
    skip_empty_lines: true,
    relax_column_count: false,
    cast: false,
  }) as string[][];
  const [headers, ...rows] = records;
  if (!headers?.length || headers.every((header) => !header.trim())) {
    throw new Error('CSV sem cabeçalho válido.');
  }
  return { headers, rows };
}

export async function readCsv(filePath: string, options: { delimiter?: string; encoding?: BufferEncoding } = {}): Promise<CsvData> {
  return parseCsv(await readFile(filePath, options.encoding ?? 'utf8'), options.delimiter);
}
