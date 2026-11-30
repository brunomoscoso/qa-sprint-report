import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { generateReport } from './reports/reportGenerator.js';

async function main() {
  const downloads = fileURLToPath(new URL('../downloads/', import.meta.url));
  const latest = (await readdir(downloads, { withFileTypes: true }))
    .filter(entry => entry.isDirectory() && (entry.name === 'current' || /^\d{4}-\d{2}-\d{2}T/.test(entry.name)))
    .map(entry => entry.name).sort().at(-1);
  const directory = process.argv[2] ? path.resolve(process.argv[2]) : latest ? path.join(downloads, latest) : null;
  if (!directory) throw new Error('Nenhuma execução descarregada.');
  console.log(`Relatório HTML gerado: ${await generateReport(directory)}`);
}
main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
