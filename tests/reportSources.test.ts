import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readReportSources, writeReportSources, selectReportExports } from '../src/utils/reportSources.js';
import type { JiraQuery } from '../src/config/queries.js';
import type { ExportData } from '../src/processors/excelProcessor.js';

const query: JiraQuery = { id: 'project-current', project: 'Project', folder: 'weekly-test-executions-dev', jql: 'current period', enabled: true };
function data(q: JiraQuery, file = path.join('downloads/current', q.folder, q.id, `${q.id}.xlsx`)): ExportData {
  return { query: q, file, rows: [], issues: [], headers: [], warnings: [] };
}

test('ignora períodos antigos, queries alteradas e cópias, mantendo um bloco por fonte', () => {
  const old = { ...query, id: 'project-old', jql: 'old period' };
  const qua = { ...query, folder: 'weekly-test-executions-qua' };
  const current = data(query);
  const warnings: string[] = [];
  const results = selectReportExports([data(old), data({ ...query, jql: 'changed' }),
    data(query, 'copy.xlsx'), current, data(qua)], [query, qua], message => warnings.push(message));
  assert.deepEqual(results, [current, data(qua)]);
  assert.equal(warnings.length, 0);
  assert.deepEqual(selectReportExports([data(query, 'one.xlsx'), data(query, 'two.xlsx')], [query], message => warnings.push(message)), []);
  assert.equal(warnings.length, 1);
});

test('manifesto exclui dados antigos de consultas falhadas e preserva fontes não selecionadas', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'qa-sources-'));
  const other = { ...query, id: 'other', project: 'Other' };
  const configured = [query, other];
  assert.deepEqual(await readReportSources(directory, configured), configured);
  // Início de uma execução completa: nenhuma consulta antiga é elegível.
  await writeReportSources(directory, []);
  assert.deepEqual(await readReportSources(directory, configured), []);
  // Apenas uma consulta produziu dados; a outra falhou.
  await writeReportSources(directory, [query]);
  assert.deepEqual(selectReportExports([data(query), data(other)], await readReportSources(directory, configured), () => {}), [data(query)]);
  // Atualização parcial da outra consulta mantém o primeiro projeto.
  await writeReportSources(directory, [query, other]);
  assert.deepEqual(await readReportSources(directory, configured), configured);
  assert.deepEqual(await readReportSources(directory, [{ ...query, jql: 'new dates' }, other]), [other]);
});
