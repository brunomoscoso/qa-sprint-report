import assert from 'node:assert/strict';
import test from 'node:test';
import { currentSprintFromCells, currentSprintFromExports } from '../src/utils/sprintReference.js';
import { parseIssueRows, type ExportData } from '../src/processors/excelProcessor.js';
import { buildQueries } from '../src/queries/registry.js';
import { sprints } from '../src/config/sprints.js';
import { buildSprintMetrics } from '../src/reports/sprintMetrics.js';
import { renderReport } from '../src/reports/reportGenerator.js';

test('escolhe o maior número entre células e listas sem comparação alfabética', () => {
  assert.equal(currentSprintFromCells(['TEAM_9, TEAM_10', 'TEAM_8'])?.currentSprintNumber, 10);
  assert.equal(currentSprintFromCells(['ITMF_INT_DXC_2611',
    'ITMF_INT_DXC_2609,\nITMF_INT_DXC_2610, ITMF_INT_DXC_2611, ITMF_INT_DXC_2612'])?.currentSprintNumber, 2612);
  assert.equal(currentSprintFromCells(['TEAM_12;TEAM_11\nOTHER_9999'], 'TEAM')?.currentSprintNumber, 12);
  assert.equal(currentSprintFromCells(['', 'invalid', 'TEAM_9007199254740992']), null);
});

test('configuracao manual prevalece sobre as sprints do Excel', async () => {
  const project = { ...sprints[0]!, currentSprintNumber: 2610, previousSprintNumber: 2611 };
  const initial = buildQueries([project]);
  assert.ok(initial.some(query => query.folder === 'stories-carried-over'));
  const scope: ExportData = { file: 'scope.xlsx',
    query: initial.find(query => query.folder === 'stories-in-scope-qa')!,
    ...parseIssueRows([['Key', 'Summary', 'Sprint'],
      ['US-1', 'Story', `${project.sprint}_2610`],
      ['US-1', 'Story', `${project.sprint}_2612`]]) };
  const other = { ...scope, query: { ...scope.query, project: 'Other' },
    rows: [{ ...scope.rows[0]!, fields: { Sprint: `${project.sprint}_9999` } }] };
  const current = currentSprintFromExports([scope, other], project.project, project.sprint)!;
  assert.equal(current.currentSprintNumber, 2612);
  const dependent = buildQueries([{ ...project, currentSprintNumber: project.currentSprintNumber }])
    .find(query => query.folder === 'stories-carried-over')!;
  assert.ok(dependent.jql.includes(`sprint in ("${project.sprint}_2610") and sprint in ("${project.sprint}_2611")`));
  assert.equal(buildSprintMetrics([scope])[0]!.currentSprint?.currentSprintNumber, sprints[0]!.currentSprintNumber);
  const html = await renderReport([scope], 'test', '.');
  assert.ok(html.includes('<th>Sprint</th>'));
  assert.ok(html.includes(`<td>${sprints[0]!.currentSprintNumber}</td><td>Stories — in Scope QA</td>`));
  assert.equal(currentSprintFromExports([other], project.project, project.sprint), null);
});
