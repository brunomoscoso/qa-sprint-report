import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';
import { renderReport } from '../src/reports/reportGenerator.js';
import { parseIssueRows, type ExportData } from '../src/processors/excelProcessor.js';
import { buildJql } from '../src/queries/stories-in-scope-qa/query.js';

test('seleção filtra todos os conteúdos, Outlook, impressão e HTML guardado', async () => {
  const projects = ['Projeto A', 'Projeto B & "C"', 'Projeto D'];
  const exports: ExportData[] = projects.flatMap(project =>
    ['stories-in-scope-qa', 'weekly-test-executions-dev', 'weekly-test-executions-qua', 'stories-carried-over'].map(folder => ({
      file: 'missing/export.xlsx',
      query: { id: project, project, folder, jql: buildJql(project, 1), enabled: true },
      ...parseIssueRows([['Key', 'Summary', 'Story Points', 'Sprint'], ['US-1', 'Story', '5', 'Sprint 1']]),
    })));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setContent(await renderReport(exports, 'test', '.'));
    for (const project of projects) {
      const block = page.locator('.project-report').filter({ has: page.getByRole('heading', { name: project, exact: true }) });
      assert.equal(await block.count(), 1);
      assert.equal(await block.locator('.sprint-summary').count(), 1);
      assert.equal(await block.locator('.report-section').count(), 3);
      assert.equal(await block.locator('.panel').count(), 0);
    }
    await page.locator('#clear-projects').click();
    assert.equal(await page.locator('[data-project]:visible').count(), 0);
    assert.equal(await page.locator('#empty-project-selection').isVisible(), true);
    await page.getByRole('checkbox', { name: projects[1], exact: true }).check();
    assert.equal(await page.locator('#report-content [data-project]:visible').count(), 1);
    assert.equal(await page.locator('.project-report:visible .report-section').count(), 3);
    assert.equal(await page.locator('#query-content').count(), 0);
    assert.equal(await page.locator('[data-query-list]:visible').count(), 0);
    await page.getByRole('checkbox', { name: 'Mostrar queries utilizadas', exact: true }).check();
    assert.equal(await page.locator('[data-query-list]:visible').count(), 1);
    assert.deepEqual(await page.locator('[data-query-list]:visible pre').allTextContents(),
      exports.filter(data => data.query.project === projects[1]).map(data => data.query.jql));
    const copied = await page.evaluate(() => {
      const source = document.getElementById('report-content')!;
      return (window as unknown as { createEmailClipboardHtml: (source: HTMLElement) => string }).createEmailClipboardHtml(source);
    });
    assert.ok(copied.includes('Projeto B &amp;'));
    assert.ok(!copied.includes('Projeto A'));
    assert.ok(!copied.includes('Projeto D'));
    await page.emulateMedia({ media: 'print' });
    assert.equal(await page.locator('.project-picker').isVisible(), false);
    assert.equal(await page.locator('#report-content [data-project]:visible').count(), 1);
    await page.emulateMedia({ media: 'screen' });
    const saved = await page.content();
    await page.goto('about:blank');
    await page.setContent(saved);
    assert.equal(await page.locator('[data-project-toggle]:checked').count(), 1);
    assert.equal(await page.locator('#report-content [data-project]:visible').count(), 1);
    await page.locator('#select-all-projects').click();
    assert.equal(await page.locator('#show-queries').isChecked(), true);
    assert.equal(await page.locator('[data-query-list]:visible').count(), 3);
    await page.locator('#show-queries').uncheck();
    assert.equal(await page.locator('[data-query-list]:visible').count(), 0);
    assert.equal(await page.locator('[data-project-toggle]:not(:checked)').count(), 0);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
