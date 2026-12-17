import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { buildQueries } from '../src/queries/registry.js';
import { validateQueries } from '../src/config/queries.js';
import { parseIssueRows, type ExportData } from '../src/processors/excelProcessor.js';
import { buildSprintMetrics } from '../src/reports/sprintMetrics.js';
import { renderReport } from '../src/reports/reportGenerator.js';

const current = {
  project: 'Projeto repetido', sprint: 'TEAM', sprintsID: [{ id: 102 }],
  currentSprintNumber: '2612', previousSprintNumber: '2611',
  sprintStart: '2026-12-01', sprintEnd: '2026-12-31',
};
const closed = { ...current, sprintsID: [{ id: 101 }], currentSprintNumber: '2611',
  previousSprintNumber: '2610', sprintStart: '2026-11-01', sprintEnd: '2026-11-30' };

test('projetos repetidos geram destinos independentes e estáveis para todas as consultas', () => {
  for (const second of [closed, { ...closed, sprintsID: current.sprintsID },
    { ...closed, sprintStart: current.sprintStart, sprintEnd: current.sprintEnd }]) {
    const queries = validateQueries(buildQueries([current, second]));
    assert.equal(queries.length, 16);
    assert.equal(new Set(queries.map(query => `${query.folder}/${query.id}`)).size, 16);
    assert.equal(new Set(queries.map(query => query.blockId)).size, 2);
    assert.deepEqual(buildQueries([second, current]).slice(8), queries.slice(0, 8));
    assert.deepEqual(buildQueries([current]), queries.slice(0, 8));
  }
});

test('relatório mantém números, datas, métricas e seleção dentro de cada bloco', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'qa-sprint-blocks-'));
  const exports: ExportData[] = [];
  for (const [index, config] of [current, closed].entries()) {
    const points = index === 0 ? 10 : 20;
    for (const query of buildQueries([config])) {
      const destination = path.join(directory, query.folder, query.id);
      await mkdir(destination, { recursive: true });
      const weekly = query.folder.startsWith('weekly-');
      exports.push({ query, file: path.join(destination, 'export.xlsx'), ...parseIssueRows([
        ['Key', 'Summary', 'Story Points', 'Sprint', 'T', 'Status'],
        [`US-${index + 1}`, `Exclusivo ${config.currentSprintNumber}`, String(points),
          `TEAM_${config.currentSprintNumber}, TEAM_${config.previousSprintNumber}`, 'Story', 'Done'],
      ]) });
      if (weekly) {
        const environment = query.folder.endsWith('dev') ? 'dev' : 'qua';
        await writeFile(path.join(destination, `${environment}-test-executions.json`), JSON.stringify([{
          key: `US-${index + 1}`, url: 'https://example.test/story', status: 'opened',
          fieldsStatus: 'extracted', storyPoints: 5, error: null,
          executions: [{ key: `US-${index + 1}`, url: 'https://example.test/te' }],
        }]));
      }
    }
  }
  const metrics = buildSprintMetrics(exports, new Date('2026-12-17T12:00:00Z'));
  assert.deepEqual(metrics.map(group => group.scope.points), [10, 20]);
  assert.deepEqual(metrics.map(group => group.currentSprint?.currentSprintNumber), ['2612', '2611']);
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(await renderReport(exports, 'test', directory));
    const blocks = page.locator('.project-report').filter({ has: page.locator('h2', { hasText: current.project }) });
    assert.equal(await blocks.count(), 2);
    for (const [index, config] of [current, closed].entries()) {
      const block = blocks.nth(index);
      assert.equal(await block.locator('.sprint-summary').count(), 1);
      assert.match(await block.innerText(), new RegExp(`Sprint ${config.currentSprintNumber}`));
      assert.match(await block.locator('.sprint-details').innerText(), index === 0 ? /01\/12\/2026 a 31\/12\/2026/ : /01\/11\/2026 a 30\/11\/2026/);
      assert.equal(await block.locator('.report-section').count(), 4);
      for (const environment of ['DEV', 'QUA']) {
        const weekly = block.locator('.report-section').filter({ has: page.getByRole('heading', { name: `Atividades em Ambiente ${environment}`, exact: true }) });
        const text = await weekly.innerText();
        assert.match(text, index === 0 ? /50%/ : /25%/);
        assert.doesNotMatch(text, index === 0 ? /Sprint 101/ : /Sprint 102/);
      }
      assert.doesNotMatch(await block.locator('.project-content').innerText(), new RegExp(`Exclusivo ${index === 0 ? '2611' : '2612'}`));
    }
    await page.locator('#clear-projects').click();
    await page.getByRole('checkbox', { name: `${current.project} — Sprint 2611`, exact: true }).check();
    assert.equal(await blocks.nth(0).isVisible(), false);
    assert.equal(await blocks.nth(1).isVisible(), true);
    const copied = await page.evaluate(() => (window as unknown as {
      createEmailClipboardHtml: (source: HTMLElement) => string;
    }).createEmailClipboardHtml(document.getElementById('report-content')!));
    assert.match(copied, /Exclusivo 2611/);
    assert.doesNotMatch(copied, /Exclusivo 2612/);
  } finally { await browser.close(); }
});
