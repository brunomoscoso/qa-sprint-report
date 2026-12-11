import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runQueryAttempt } from '../src/utils/queryAttempt.js';
import { selectQueries } from '../src/utils/querySelection.js';
import { createRunDirectory } from '../src/utils/runDirectory.js';
import type { JiraQuery } from '../src/config/queries.js';
import { readExcelExports, parseIssueRows } from '../src/processors/excelProcessor.js';
import { renderReport, readWeeklyStories } from '../src/reports/reportGenerator.js';
import { buildSprintMetrics } from '../src/reports/sprintMetrics.js';

const query: JiraQuery = { id: 'sprint-1', folder: 'stories-with-tests', project: 'Project', jql: 'Sprint = 1', enabled: true };

test('filtros selecionam uma consulta/projeto e rejeitam erros sem executar tudo', () => {
  const other = { ...query, project: 'Other', id: 'other' };
  const queries = [query, other, { ...query, folder: 'stories-without-tests' }];
  assert.deepEqual(selectQueries(queries, ['--query', query.folder, '--project', 'Project']).queries, [query]);
  assert.deepEqual(selectQueries(queries, ['--id', 'other']).queries, [other]);
  assert.equal(selectQueries(queries, ['--list']).list, true);
  for (const args of [['--query'], ['--query', 'typo'], ['--unknown'], ['--project', 'Other', '--id', 'sprint-1']]) {
    assert.throws(() => selectQueries(queries, args));
  }
});

test('falha preserva resultados anteriores; próxima consulta e atualização parcial funcionam', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'qa-query-'));
  const directory = await createRunDirectory(root, true);
  const target = path.join(directory, query.folder, query.id);
  await mkdir(target, { recursive: true });
  await writeFile(path.join(target, 'result.xlsx'), 'previous');
  await writeFile(path.join(root, 'output/current/report.html'), 'previous report');
  await createRunDirectory(root, true);
  assert.equal(await readFile(path.join(root, 'output/current/report.html'), 'utf8'), 'previous report');
  const failed = await runQueryAttempt(directory, query, async staging => {
    await writeFile(path.join(staging, 'result.xlsx'), 'broken');
    throw new Error('Download failed');
  });
  assert.equal(failed.status, 'failed');
  assert.equal(failed.previousData, true);
  assert.equal(await readFile(path.join(target, 'result.xlsx'), 'utf8'), 'previous');
  const next = { ...query, folder: 'stories-without-tests' };
  const complete = await runQueryAttempt(directory, next, async (staging, ready) => {
    await writeFile(path.join(staging, 'result.xlsx'), 'new'); ready();
  });
  assert.equal(complete.status, 'complete');
  const partial = await runQueryAttempt(directory, query, async (staging, ready) => {
    await writeFile(path.join(staging, 'result.xlsx'), 'partial'); ready();
    throw new Error('Story visit failed');
  });
  assert.equal(partial.status, 'partial');
  assert.equal(await readFile(path.join(target, 'result.xlsx'), 'utf8'), 'partial');
  assert.equal(await readFile(path.join(directory, next.folder, next.id, 'result.xlsx'), 'utf8'), 'new');
  assert.ok(!(await readdir(path.dirname(directory))).some(name => name.startsWith('.query-')));
  await assert.rejects(runQueryAttempt(directory, { ...query, id: '../escape' }, async () => {}));
});

test('Excel inválido é omitido na leitura tolerante e continua a falhar na validação de downloads', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'qa-corrupt-'));
  await writeFile(path.join(directory, 'broken.xlsx'), 'not a zip');
  const warnings: string[] = [];
  assert.deepEqual(await readExcelExports(directory, message => warnings.push(message)), []);
  assert.equal(warnings.length, 1);
  await assert.rejects(readExcelExports(directory));
});

test('repete a consulta até recuperar, sem misturar ficheiros entre tentativas', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'qa-retry-'));
  const directory = await createRunDirectory(root, true);
  let calls = 0;
  const retries: number[] = [];
  const status = await runQueryAttempt(directory, query, async (staging, ready) => {
    calls++;
    assert.deepEqual(await readdir(staging), ['query.json']);
    await writeFile(path.join(staging, 'result.xlsx'), `attempt ${calls}`);
    if (calls < 3) throw new Error('Temporary error');
    ready();
  }, { maxAttempts: 3, delayMs: 0, onRetry: attempt => { retries.push(attempt); } });
  assert.equal(status.status, 'complete');
  assert.equal(status.attempts, 3);
  assert.deepEqual(retries, [2, 3]);
  assert.equal(await readFile(path.join(directory, query.folder, query.id, 'result.xlsx'), 'utf8'), 'attempt 3');
});

test('esgota tentativas e recupera o Excel parcial válido de uma tentativa anterior', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'qa-retry-partial-'));
  const directory = await createRunDirectory(root, true);
  let calls = 0;
  const status = await runQueryAttempt(directory, query, async (staging, ready) => {
    calls++;
    if (calls === 1) {
      await writeFile(path.join(staging, 'result.xlsx'), 'usable partial');
      ready();
    }
    throw new Error(`Failure ${calls}`);
  }, { maxAttempts: 3, delayMs: 0 });
  assert.equal(status.status, 'partial');
  assert.equal(status.attempts, 3);
  assert.equal(status.error, 'Failure 3');
  assert.equal(await readFile(path.join(directory, query.folder, query.id, 'result.xlsx'), 'utf8'), 'usable partial');
});

test('relatório mantém cobertura disponível sem âmbito e identifica dados parciais', async () => {
  const data = { file: 'missing.xlsx', query, ...parseIssueRows([
    ['Key', 'Summary', 'Story Points'], ['US-1', 'Tested', '5'],
  ]) };
  const metrics = buildSprintMetrics([data])[0]!;
  assert.equal(metrics.withTests.points, 5);
  assert.equal(metrics.scope.points, null);
  assert.equal(metrics.withTestsPercentage, null);
  const html = await renderReport([data], 'test', '.', [{
    project: 'Project', folder: query.folder, id: query.id, status: 'partial',
    attemptedAt: '2026-12-02T10:00:00Z', previousData: false,
  }]);
  assert.ok(!html.includes('Estado da atualização'));
  assert.ok(html.includes('Stories with tests'));
  const directory = await mkdtemp(path.join(tmpdir(), 'qa-manifest-'));
  await writeFile(path.join(directory, 'dev-test-executions.json'), '{}');
  assert.equal(await readWeeklyStories({ ...data, file: path.join(directory, 'data.xlsx') }), null);
});
