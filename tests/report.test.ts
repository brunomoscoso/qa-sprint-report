import assert from 'node:assert/strict';
import test from 'node:test';
import { parseIssueRows, type ExportData } from '../src/processors/excelProcessor.js';
import { buildSprintMetrics, summarizeExport, summarizeDevPoints } from '../src/reports/sprintMetrics.js';
import type { DevStoryVisit } from '../src/services/devTestExecutions.js';
import { renderReport } from '../src/reports/reportGenerator.js';
import { buildJql as buildScopeJql } from '../src/queries/stories-in-scope-qa/query.js';

const headers = ['Key', 'Summary', 'Story Points', 'Links', 'T', 'Status', 'Sprint'];
test('tabela de conclusão inclui apenas os três estados e deduplica Stories', async () => {
  const data = source('stories-ready-for-production', [
    ['US-1', 'Concluída', '3', '', 'Story', 'Done'],
    ['US-1', 'Concluída', '3', '', 'Story', 'Done'],
    ['US-2', '<Aceite>', '', '', 'Story', ' accepted '],
    ['US-3', 'Produção', '0', '', 'Story', 'Ready for Production'],
    ['US-4', 'Em curso', '8', '', 'Story', 'In Progress'],
    ['US-5', 'Sem estado', '2', '', 'Story', ''],
    ['US-6', 'Feature', '5', '', 'Feature', 'Done'],
  ]);
  const html = await renderReport([data], 'test', '.');
  const table = html.match(/<section class="report-section production-stories"[\s\S]*?<\/section>/)![0];
  for (const key of ['US-1', 'US-2', 'US-3']) assert.ok(table.includes(key));
  for (const key of ['US-4', 'US-5', 'US-6']) assert.ok(!table.includes(key));
  assert.equal((table.match(/<tbody>([\s\S]*?)<\/tbody>/)![1]!.match(/<tr>/g) ?? []).length, 3);
  assert.ok(table.includes('&lt;Aceite&gt;'));
  assert.ok(table.includes('Por definir'));
  assert.ok(table.includes('<td>0</td>'));
  const empty = await renderReport([source('stories-ready-for-production', [])], 'test', '.');
  assert.ok(empty.includes('Sem Stories em Done, Accepted ou Ready for Production'));
});
test('percentagem concluída usa SP filtrados e âmbito do mesmo projeto e sprint', async () => {
  const completed = source('stories-ready-for-production', [
    ['US-1', 'Done', '3', '', 'Story', 'Done'],
    ['US-1', 'Duplicado', '3', '', 'Story', 'Done'],
    ['US-2', 'Accepted', '2', '', 'Story', 'Accepted'],
    ['US-3', 'Ready', '5', '', 'Story', 'Ready for Production'],
    ['US-4', 'Em curso', '90', '', 'Story', 'In Progress'],
    ['US-5', 'Sem SP', '', '', 'Story', 'Done'],
  ]);
  const scope = source('stories-in-scope-qa', [['SCOPE-1', 'Scope', '80']]);
  const otherSprint = { ...scope, query: { ...scope.query, id: 'sprint-2', jql: buildScopeJql('Project', 2) } };
  const otherProject = { ...scope, query: { ...scope.query, project: 'Other', jql: buildScopeJql('Other', 1) } };
  async function result(exports: ExportData[]) {
    const html = await renderReport(exports, 'test', '.');
    return html.match(/<section class="report-section production-stories"[\s\S]*?<\/section>/)![0];
  }
  assert.ok((await result([completed, otherSprint, otherProject, scope])).includes('<b>12,5%</b>'));
  assert.ok((await result([completed, otherSprint, otherProject])).includes('<b>—</b>'));
  assert.ok((await result([completed, source('stories-in-scope-qa', [])])).includes('<b>—</b>'));
  assert.ok((await result([source('stories-ready-for-production', []), scope])).includes('<b>0%</b>'));
});

test('percentagem DEV soma as linhas da tabela e divide pelos SP no âmbito', () => {
  const story: DevStoryVisit = { key: 'US-1', url: '', executions: [{ key: 'TE-1', url: '' }, { key: 'TE-2', url: '' }],
    status: 'opened', fieldsStatus: 'extracted', storyPoints: 5, error: null };
  assert.deepEqual(summarizeDevPoints([story], 80), { points: 10, scopePoints: 80, percentage: 12.5 });
  assert.equal(summarizeDevPoints([story], 0).percentage, null);
  assert.equal(summarizeDevPoints([story], null).percentage, null);
  assert.equal(summarizeDevPoints(null, 80).percentage, null);
  assert.equal(summarizeDevPoints([{ ...story, fieldsStatus: 'missing-points', storyPoints: null }], 80).percentage, null);
  assert.equal(summarizeDevPoints([{ ...story, status: 'failed' }], 80).percentage, null);
  assert.equal(summarizeDevPoints([{ ...story, fieldsStatus: 'not-story' }], 80).percentage, 0);
  assert.equal(summarizeDevPoints([{ ...story, storyPoints: 0 }], 80).percentage, 0);
  assert.equal(summarizeDevPoints([], 80).percentage, 0);
});
function source(folder: string, rows: string[][]): ExportData {
  return { file: 'C:/example/export.xlsx', query: {
    id: 'project-sprint-1', folder, project: 'Project', jql: buildScopeJql('Project', 1), enabled: true,
  }, ...parseIssueRows([headers, ...rows]) };
}

test('ignora rodapés, preserva zero e deduplica issues e GTRs de Test Runs', () => {
  const data = source('stories-by-sprint', [
    ['ABC-1', 'Story', '2.5', 'GTR-1, GTR-1, GTR-2'],
    ['ABC-1', 'Story', '2.5', 'GTR-3'],
    ['ABC-2', 'Zero', '0', 'GTR-1'],
    [], ['Created at 30/Nov/26', '', '', ''],
  ]);
  assert.equal(data.rows.length, 3);
  assert.equal(data.issues.length, 2);
  assert.equal(summarizeExport(data).points, 2.5);
  assert.deepEqual(summarizeExport(data).gtrs, ['GTR-1', 'GTR-2', 'GTR-3']);
});

test('soma SP disponíveis mesmo com issues sem estimativa ou valores contraditórios', () => {
  assert.equal(summarizeExport(source('stories-by-sprint', [['ABC-1', 'Missing', '']])).points, 0);
  const partial = summarizeExport(source('stories-by-sprint', [
    ['ABC-1', 'Missing', ''], ['ABC-2', 'Estimated', '5'], ['ABC-3', 'Estimated', '3'],
  ]));
  assert.equal(partial.points, 8);
  assert.equal(partial.count, 3);
  assert.equal(partial.missingPoints, 1);
  const conflicting = source('stories-by-sprint', [['ABC-1', 'Story', '2'], ['ABC-1', 'Story', '3']]);
  assert.equal(summarizeExport(conflicting).points, 0);
  assert.equal(conflicting.warnings.length, 1);
  assert.equal(summarizeExport(source('stories-by-sprint', [])).points, 0);
  assert.equal(summarizeExport(undefined).count, null);
});

test('calcula as percentagens por SP e evita divisão por zero', () => {
  const rows = [['ABC-1', 'Story', '3'], ['ABC-2', 'Story', '1']];
  const metrics = buildSprintMetrics([
    source('stories-by-sprint', rows), source('stories-with-tests', [rows[0]!]),
    source('stories-without-tests', [rows[1]!]),
  ])[0]!;
  assert.equal(metrics.withTestsPercentage, 75);
  assert.equal(metrics.withoutTestsPercentage, 25);
  assert.equal(buildSprintMetrics([source('stories-by-sprint', [])])[0]!.withTestsPercentage, null);
});

test('âmbito QA aceita o legado equivalente e não reutiliza a antiga query de Features', () => {
  const base = source('stories-by-sprint', [['ABC-1', 'Story', '3', '', 'Story']]);
  const mixed = source('stories-percent-story-points', [
    ['ABC-1', 'Story', '3', '', 'Story'], ['ABC-2', 'Feature', '5', '', 'Feature'],
    ['ABC-3', 'Requirement', '2', '', 'Requirement'],
  ]);
  const derived = buildSprintMetrics([base, mixed])[0]!;
  assert.equal(derived.scope.count, 1);
  assert.equal(derived.scope.points, 3);
  const dedicated = source('stories-in-scope-qa', [['ABC-4', 'Story', '8', '', 'Story']]);
  dedicated.query.jql = buildScopeJql('Project', 1);
  assert.equal(buildSprintMetrics([base, mixed, dedicated])[0]!.scope.points, 8);
  dedicated.query.jql = 'project in ("Project") and issuetype = Feature and Sprint = 1';
  assert.equal(buildSprintMetrics([mixed, dedicated])[0]!.scope.count, null);
  assert.equal(buildSprintMetrics([base])[0]!.scope.count, 1);
});

test('relatório funciona sem downloads duplicados e mantém os indicadores', () => {
  const rows = [['ABC-1', 'Story', '3', 'GTR-1, GTR-2'], ['ABC-2', 'Story', '1', '']];
  const scope = source('stories-in-scope-qa', rows);
  const withTests = source('stories-with-tests', [rows[0]!]);
  const withoutTests = source('stories-without-tests', [rows[1]!]);
  const canonical = buildSprintMetrics([scope, withTests, withoutTests]);
  const legacy = buildSprintMetrics([
    source('stories-by-sprint', rows), source('gtr-with-tests', [rows[0]!]),
    scope, withTests, withoutTests,
  ]);
  assert.equal(canonical.length, 1);
  assert.deepEqual(canonical, legacy);
  assert.equal(canonical[0]!.withTestsPercentage, 75);
  assert.equal(canonical[0]!.scope.points, 4);
  assert.deepEqual(canonical[0]!.gtrs, ['GTR-1', 'GTR-2']);
  const staleDuplicate = source('gtr-with-tests', [['ABC-9', 'Old', '99', 'GTR-999']]);
  assert.deepEqual(buildSprintMetrics([scope, withTests, staleDuplicate])[0]!.gtrs, ['GTR-1', 'GTR-2']);
});

test('HTML escapa o projeto e apresenta apenas o resumo', async () => {
  const data = source('stories-by-sprint', [
    ['ABC-1', '<script>alert(1)</script>', '2'],
  ]);
  data.query.project = '<script>alert(1)</script>';
  const html = await renderReport([data], 'test-run', 'C:/output');
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(!html.includes('Detalhe por query'));
  assert.ok(!html.includes('Exportações utilizadas'));
  assert.ok(!html.includes('{{SECTIONS}}'));
});

test('percentagem Story usa SP de Story e Feature e exclui Requirement', () => {
  const base = source('stories-by-sprint', []);
  const mixed = source('stories-percent-story-points', [
    ['ABC-1', 'Story', '6', '', 'Story'], ['ABC-2', 'Feature', '2', '', 'Feature'],
    ['ABC-3', 'Requirement', '100', '', 'Requirement'],
    ['ABC-1', 'Run duplicado', '6', '', 'Story'],
  ]);
  assert.equal(buildSprintMetrics([base, mixed])[0]!.storyPercentage, 75);
  assert.equal(buildSprintMetrics([base])[0]!.storyPercentage, null);
  assert.equal(buildSprintMetrics([base, source('stories-percent-story-points', [])])[0]!.storyPercentage, null);
  assert.equal(buildSprintMetrics([base, source('stories-percent-story-points', [
    ['ABC-1', 'Story', '', '', 'Story'], ['ABC-2', 'Feature', '2', '', 'Feature'],
  ])])[0]!.storyPercentage, 0);
});
