import assert from 'node:assert/strict';
import test from 'node:test';
import { parseIssueRows, type ExportData } from '../src/processors/excelProcessor.js';
import { buildCarriedOverMetrics } from '../src/reports/carriedOverMetrics.js';
import { renderReport } from '../src/reports/reportGenerator.js';

function fixture(current: string | number = 2611): ExportData {
  return { file: 'carried.xlsx', query: { id: 'carried', folder: 'stories-carried-over', project: 'Project', enabled: true,
    jql: `sprint in ("TEAM_${current}") and sprint in ("TEAM_2610")`,
    carriedOver: { currentSprint: `TEAM_${current}`, sprintPrefix: 'TEAM', currentSprintNumber: current },
  }, ...parseIssueRows([['Key', 'Summary', 'T', 'Story Points', 'Sprint'],
    ['US-1', 'Story', 'Story', '3', 'TEAM_2612, TEAM_2610, TEAM_2609, TEAM_2611'],
    ['US-1', 'Duplicate', 'Story', '3', 'TEAM_2610'],
    ['US-2', 'Story', 'Story', '2', 'TEAM_2609, TEAM_2611'],
    ['US-3', 'Story', 'Story', '2', 'TEAM_2609, TEAM_2611'],
    ['BUG-1', 'Bug', 'Bug', '99', 'TEAM_2609'],
  ]) };
}

test('preserva underscores e ordena os segmentos numericamente', async () => {
  const data = fixture('2612_10');
  data.query.jql = 'sprint in ("TEAM_2612_10") and sprint in ("TEAM_2612_9")';
  Object.assign(data, parseIssueRows([['Key', 'Summary', 'T', 'Story Points', 'Sprint'],
    ['US-1', 'Story', 'Story', '3', 'TEAM_2612_10, TEAM_2612_9, TEAM_2611_03'],
    ['US-2', 'Story', 'Story', '2', 'TEAM_2612_10, TEAM_2612_9'],
  ]));
  const result = buildCarriedOverMetrics(data);
  assert.equal(result.currentSprint, 'TEAM_2612_10');
  assert.deepEqual(result.groups.map(group => group.sprint), ['TEAM_2611_03', 'TEAM_2612_9']);
  delete data.query.carriedOver;
  assert.deepEqual(buildCarriedOverMetrics(data), result);
  assert.ok((await renderReport([data], 'test', '.')).includes('TEAM_2611_03'));
});

test('sprint atual manual prevalece sobre a JQL; legado usa a JQL', () => {
  for (const pair of [[2610, 2611], [2611, 2610], [2701, 2612]]) {
    const data = fixture();
    data.query.jql = `sprint in ("TEAM_${pair[0]}") and sprint in ("TEAM_${pair[1]}")`;
    data.query.carriedOver = { currentSprint: 'TEAM_2610', sprintPrefix: 'TEAM', currentSprintNumber: 2610 };
    assert.equal(buildCarriedOverMetrics(data).currentSprint, 'TEAM_2610');
    delete data.query.carriedOver;
    assert.equal(buildCarriedOverMetrics(data).currentSprint, `TEAM_${Math.max(...pair)}`);
  }
});

test('conta keys únicas e agrupa pela sprint anterior mais antiga, independentemente da ordem', () => {
  const result = buildCarriedOverMetrics(fixture());
  assert.equal(result.count, 3);
  assert.equal(result.points, 7);
  assert.deepEqual(result.groups.map(g => [g.sprint, g.count, g.points]), [['TEAM_2609', 3, 7]]);
  const next = buildCarriedOverMetrics(fixture(2612));
  assert.deepEqual(next.groups.map(g => [g.sprint, g.count, g.points]), [['TEAM_2609', 3, 7]]);
  const old = fixture();
  delete old.query.carriedOver;
  assert.deepEqual(buildCarriedOverMetrics(old), result);
});

test('mantém totais conciliados com sprints desconhecidas e SP em falta ou contraditórios', () => {
  const data = fixture();
  Object.assign(data, parseIssueRows([['Key', 'Summary', 'T', 'Story Points', 'Sprint'],
    ['US-1', 'Story', 'Story', '0', 'TEAM_2611, TEAM_2612, OTHER_2610'],
    ['US-2', 'Story', 'Story', '', ''],
    ['US-3', 'Story', 'Story', '3', 'TEAM_2610'],
    ['US-3', 'Story', 'Story', '5', 'TEAM_2609'],
  ]));
  const result = buildCarriedOverMetrics(data);
  assert.equal(result.count, 3);
  assert.equal(result.points, 0);
  assert.equal(result.missingPoints, 2);
  assert.equal(result.groups.find(g => g.sprint === 'Sprint anterior por identificar')?.count, 2);
  assert.equal(result.groups.reduce((sum, group) => sum + group.count, 0), result.count);
});

test('renderiza a tabela carried-over e o total sem exigir queries de âmbito', async () => {
  const html = await renderReport([fixture()], 'test', '.');
  assert.ok(html.includes('<th>Sprint anterior</th><th>US</th>'));
  assert.ok(html.includes('<th>Total</th><td>3</td><td>7</td>'));
  assert.ok(html.includes('TEAM_2609</td><td>3</td><td>7</td>'));
  assert.ok(!html.includes('TEAM_2611</td>'));
});
