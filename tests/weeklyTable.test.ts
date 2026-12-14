import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseIssueRows } from '../src/processors/excelProcessor.js';
import { renderReport } from '../src/reports/reportGenerator.js';
import type { WeeklyStoryVisit } from '../src/services/weeklyTestExecutions.js';

for (const environment of ['dev', 'qua'] as const) test(`${environment}: todas as cinco TEs aparecem, incluindo a que só tem links não Story`, async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'qa-weekly-table-'));
  const rows = [
    ['MFINTA-7472', 'Execution', 'MFINTA-7471, MFINTA-7469'],
    ['MFINTA-7487', 'Execution', 'MFINTA-7396, MFINTA-7168'],
    ['MFINTA-7480', 'Execution', 'MFINTA-7479, MFINTA-7454'],
    ['MFINTA-7478', 'Execution', 'MFINTA-7464'],
    ['MFINTA-7475', 'Execution', 'MFINTA-7423, MFINTA-7473, AO-7527'],
    ['MFINTA-7472', 'Run duplicate', 'MFINTA-7471'],
  ];
  const visit = (key: string, te: string, points: number | null): WeeklyStoryVisit => ({
    key, url: `https://jira.example.test/browse/${key}`, status: 'opened',
    fieldsStatus: points === null ? 'not-story' : 'extracted', storyPoints: points, error: null,
    executions: [{ key: te, url: `https://jira.example.test/browse/${te}` }],
  });
  const visits = [
    visit('MFINTA-7471', 'MFINTA-7472', null), visit('MFINTA-7469', 'MFINTA-7472', null),
    visit('MFINTA-7396', 'MFINTA-7487', null), visit('MFINTA-7168', 'MFINTA-7487', 5),
    visit('MFINTA-7479', 'MFINTA-7480', null), visit('MFINTA-7454', 'MFINTA-7480', 2),
    visit('MFINTA-7464', 'MFINTA-7478', 3), visit('MFINTA-7423', 'MFINTA-7475', 2),
    visit('MFINTA-7473', 'MFINTA-7475', 1), visit('AO-7527', 'MFINTA-7475', 1),
  ];
  const data = { ...parseIssueRows([['Key', 'Summary', 'Links'], ...rows]), file: path.join(directory, 'export.xlsx'),
    query: { id: environment, folder: `weekly-test-executions-${environment}`, project: 'Fixture', jql: '', enabled: true } };
  async function render() {
    const html = await renderReport([data], 'test', directory);
    return html.match(new RegExp(`<section class="report-section"><h3>Atividades em Ambiente ${environment.toUpperCase()}[\\s\\S]*?</section>`))![0];
  }
  await writeFile(path.join(directory, `${environment}-test-executions.json`), JSON.stringify(visits));
  let html = await render();
  assert.match(html, /Total de Story Points .*: <b>14<\/b>/);
  const teKeys = [...html.matchAll(/<tr><td><a[^>]*>([^<]+)<\/a><\/td>/g)].map(match => match[1]);
  assert.deepEqual(teKeys, ['MFINTA-7472', 'MFINTA-7487', 'MFINTA-7480', 'MFINTA-7478', 'MFINTA-7475', 'MFINTA-7475', 'MFINTA-7475']);
  assert.ok(html.includes('<th>TE</th><th>User story</th><th>Sem User story</th><th>SP</th>'));
  assert.match(html, /MFINTA-7472<\/a><\/td><td>-<\/td><td>.*MFINTA-7471.*MFINTA-7469.*<\/td><td>-<\/td>/);
  assert.match(html, /MFINTA-7168<\/a><\/td><td>-<\/td><td>5<\/td>/);
  assert.ok(!html.includes('Links:'));
  assert.ok(!html.includes('Sem Story confirmada'));
  assert.ok(!html.includes('>MFINTA-7396</a>'));
  // Sem visitas, todas as TEs do Excel continuam visíveis e os SP não viram zero.
  await writeFile(path.join(directory, `${environment}-test-executions.json`), 'null');
  html = await render();
  for (const key of new Set(rows.map(row => row[0]))) assert.ok(html.includes(key!));
  assert.match(html, /Recolha de Story Points pendente ou incompleta/);
  assert.match(html, /Total de Story Points .*: <b>Por definir<\/b>/);
  // Uma TE sem Links também é apresentada.
  data.rows = data.issues = parseIssueRows([['Key', 'Summary', 'Links'], ['TE-99', 'Execution', '']]).issues;
  html = await render();
  assert.match(html, /TE-99/);
  assert.match(html, /<td>-<\/td><td>-<\/td><td>-<\/td>/);
});
