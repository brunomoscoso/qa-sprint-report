import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { visitWeeklyExecutionKeys, weeklyLinkedKeys } from '../src/services/weeklyTestExecutions.js';
import { buildJql } from '../src/queries/stories-in-scope-qa/query.js';
import { parseIssueRows } from '../src/processors/excelProcessor.js';
import { renderReport } from '../src/reports/reportGenerator.js';
import type { Settings } from '../src/config/environment.js';

for (const environment of ['dev', 'qua'] as const) test(`${environment}: visita links únicos em paralelo, ignora outros tipos e apresenta TE, story e pontos`, { timeout: 60000 }, async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const context = await browser.newContext();
    await context.addCookies([{ name: 'fixture-session', value: 'test', domain: 'jira.example.test', path: '/' }]);
    const visited: string[] = [];
    let release!: () => void;
    const bothRequested = new Promise<void>(resolve => { release = resolve; });
    await context.route('https://jira.example.test/**', async route => {
      assert.match(await route.request().headerValue('cookie') ?? '', /fixture-session=test/);
      visited.push(new URL(route.request().url()).pathname);
      if (!route.request().url().endsWith('DEV-3')) {
        if (visited.length === 2) release();
        // A primeira resposta só termina quando a segunda aba também pedir a página.
        await bothRequested;
        assert.equal(context.pages().length, 3);
      }
      await route.fulfill({ status: route.request().url().endsWith('DEV-3') ? 403 : 200,
        contentType: 'text/html', body: `<h1 id="summary-val">Issue</h1><span id="type-val">${route.request().url().endsWith('DEV-2') ? 'Bug' : 'Story'}</span>${route.request().url().endsWith('DEV-2') ? '' : '<div id="customfield_10106-val">5<span aria-label="5: Edit Story Points"></span></div>'}` });
    });
    const page = await context.newPage();
    const settings: Settings = { jiraUrl: 'https://jira.example.test', email: 'test@example.test', authIssue: '',
      uiTimeout: 3000, downloadTimeout: 3000, delimiter: ',', encoding: 'utf8' };
    const directory = await mkdtemp(path.join(tmpdir(), 'qa-dev-visits-'));
    const data = parseIssueRows([['Key', 'Summary', 'Links'],
      ['TE-1', 'Execution', 'DEV-1, DEV-2'], ['TE-1', 'Run duplicate', 'DEV-1'],
      ['TE-2', 'Execution', 'https://jira.example.test/browse/DEV-1']]);
    const links = weeklyLinkedKeys(data.rows);
    assert.deepEqual([...links], [['DEV-1', ['TE-1', 'TE-2']], ['DEV-2', ['TE-1']]]);
    await visitWeeklyExecutionKeys(page, [...links.keys()], directory, settings, links, environment);
    assert.deepEqual([...visited].sort(), ['/browse/DEV-1', '/browse/DEV-2']);
    const entries = JSON.parse(await readFile(path.join(directory, `${environment}-test-executions.json`), 'utf8'));
    assert.equal(entries[0].fieldsStatus, 'extracted');
    assert.equal(entries[0].storyPoints, 5);
    assert.equal(entries[1].fieldsStatus, 'not-story');
    assert.equal(entries[1].storyPoints, null);
    const html = await renderReport([{ ...data, file: path.join(directory, 'export.xlsx'), query: {
      id: environment, folder: `weekly-test-executions-${environment}`, project: 'DEV', jql: '', enabled: true,
    } }, { ...parseIssueRows([['Key', 'Summary', 'Story Points'], ['SCOPE-1', 'Story', '80']]),
      file: 'scope.xlsx', query: { id: 'sprint-1', folder: 'stories-in-scope-qa', project: 'DEV', jql: buildJql('DEV', 1), enabled: true }
    }], 'test', directory);
    assert.ok(html.includes(`Atividades em Ambiente ${environment.toUpperCase()} —`));
    assert.ok(html.includes('12,5%'));
    assert.ok(html.includes('(10 × 100 / 80)'));
    assert.ok(html.includes('<th>TE</th><th>User story</th><th>SP</th>'));
    assert.ok(html.includes('href="https://jira.example.test/browse/DEV-1"'));
    assert.ok(html.includes('>TE-2</a>'));
    assert.ok(html.includes('<td>5</td>'));
    assert.ok(!html.includes('/browse/DEV-2'));
    assert.deepEqual(context.pages(), [page]);
    await assert.rejects(visitWeeklyExecutionKeys(page, ['DEV-3'], directory, settings, links, environment), /HTTP 403/);
    assert.equal(JSON.parse(await readFile(path.join(directory, `${environment}-test-executions.json`), 'utf8'))[0].status, 'failed');
    assert.deepEqual(context.pages(), [page]);
    await assert.rejects(visitWeeklyExecutionKeys(page, ['../invalid'], directory, settings, links, environment), /Key inválida/);
  } finally { await browser.close(); }
});
