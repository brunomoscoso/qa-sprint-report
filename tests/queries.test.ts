import assert from 'node:assert/strict';
import test from 'node:test';
import { buildQueries } from '../src/queries/registry.js';
import { getQueries, validateQueries } from '../src/config/queries.js';
import { sprints } from '../src/config/sprints.js';
import { getWeeklyPeriod } from '../src/queries/weekly-test-executions-dev/query.js';

test('executa oito queries sem JQLs repetidas', () => {
  const queries = validateQueries(buildQueries([{
    project: 'ITMF_INTEGRAÇÃO_DXC_MFINTA', sprint: 'ITMF_INT_DXC',
    sprintsID: [{ id: 4693 }], currentSprintNumber: 2609, previousSprintNumber: 2608,
  }]));
  assert.equal(queries.length, 8);
  assert.equal(new Set(queries.map(query => query.folder)).size, 8);
  assert.equal(new Set(queries.map(query => query.jql)).size, 8);
  assert.ok(!queries.some(query => ['stories-by-sprint', 'gtr-with-tests'].includes(query.folder)));
  assert.equal(queries.find(query => query.folder === 'stories-in-scope-qa')!.jql,
    'project in ("ITMF_INTEGRAÇÃO_DXC_MFINTA") and issuetype in (Story, Requirement) and Sprint = 4693');
  assert.match(queries.find(query => query.folder === 'weekly-test-executions-dev')!.jql,
    /resolutiondate >= 2026-10-26 AND resolutiondate < 2026-10-30/);
  assert.match(queries.find(query => query.folder === 'weekly-test-executions-qua')!.jql,
    /resolutiondate >= 2026-10-26 AND resolutiondate < 2026-10-29/);
  assert.match(queries.find(query => query.folder === 'stories-carried-over')!.jql,
    /sprint in \("ITMF_INT_DXC_2609"\) and sprint in \("ITMF_INT_DXC_2608"\)/);
});

test('separa projetos e sprints sem repetir as queries semanais', () => {
  const base = sprints[0]!;
  const queries = validateQueries(buildQueries([
    { ...base, project: 'Projeto Á', sprintsID: [{ id: 1 }, { id: 2 }] },
    { ...base, project: 'Projeto A', sprintsID: [{ id: 1 }] },
  ]));
  assert.equal(queries.length, 21);
  assert.equal(new Set(queries.map(query => `${query.folder}/${query.id}`)).size, 21);
  assert.equal(queries.filter(query => query.folder === 'weekly-test-executions-dev').length, 2);
});

test('rejeita destinos duplicados ou que escapam à pasta de downloads', () => {
  const query = getQueries()[0]!;
  assert.throws(() => validateQueries([query, { ...query }]));
  assert.throws(() => validateQueries([{ ...query, folder: '../outside' }]));
  assert.throws(() => validateQueries([{ ...query, id: '../outside' }]));
  assert.throws(() => validateQueries([{ ...query, jql: '' }]));
});

test('preserva a semana civil de Lisboa quando os overrides forem removidos', () => {
  assert.deepEqual(getWeeklyPeriod(new Date('2026-11-30T12:00:00Z')), {
    start: '2026-11-30', endExclusive: '2026-12-05', timeZone: 'Europe/Lisbon',
  });
});
