import assert from 'node:assert/strict';
import test from 'node:test';
import { buildQueries } from '../src/queries/registry.js';
import { sprintBlockId } from '../src/utils/sprintBlock.js';
import { validateQueries } from '../src/config/queries.js';
import { sprints } from '../src/config/sprints.js';
import { getSprintPeriod } from '../src/utils/sprintPeriod.js';
import { buildQuery as buildDev } from '../src/queries/weekly-test-executions-dev/query.js';
import { buildQuery as buildQua } from '../src/queries/weekly-test-executions-qua/query.js';
import { buildQuery as buildCarried } from '../src/queries/stories-carried-over/query.js';

test('usa os dois numeros manuais sem calcular a sprint anterior', () => {
  for (const current of [2, 2610, 2611, '2612_01', '2612-A']) {
    const config = { ...sprints[0]!, currentSprintNumber: current, previousSprintNumber: 2700 };
    const query = buildCarried({ ...config, sprintsID: [...config.sprintsID] });
    assert.deepEqual(query.sprintPair, {
      current: `${config.sprint}_${current}`, previous: `${config.sprint}_2700`,
    });
    assert.ok(query.jql.includes(`sprint in ("${config.sprint}_2700")`));
    const registered = buildQueries([config]).find(item => item.folder === 'stories-carried-over')!;
    assert.ok(registered.jql.includes(`sprint in ("${config.sprint}_${current}") and sprint in ("${config.sprint}_2700")`));
    assert.equal(registered.carriedOver?.currentSprintNumber, current);
  }
  for (const current of [0, -1, 2.5, NaN]) {
    assert.throws(() => buildCarried({ project: 'Project', sprint: 'TEAM', sprintsID: [], currentSprintNumber: current }));
  }
  assert.throws(() => buildCarried({ project: 'Project', sprint: 'TEAM', sprintsID: [] }));
});

test('executa oito queries sem JQLs repetidas', () => {
  const queries = validateQueries(buildQueries([{
    project: 'ITMF_INTEGRAÇÃO_DXC_MFINTA', sprint: 'ITMF_INT_DXC',
    sprintsID: [{ id: 4693 }], currentSprintNumber: 2609, previousSprintNumber: 2608,
    sprintStart: '2026-10-26', sprintEnd: '2026-11-06',
  }]));
  assert.equal(queries.length, 8);
  assert.equal(new Set(queries.map(query => query.folder)).size, 8);
  assert.equal(new Set(queries.map(query => query.jql)).size, 8);
  assert.match(queries.find(query => query.folder === 'stories-ready-for-production')!.jql,
    /and type = Story and Sprint = 4693 and status in \("Done", "Accepted", "Ready for Production"\)$/);
  assert.ok(!queries.some(query => ['stories-by-sprint', 'gtr-with-tests'].includes(query.folder)));
  assert.equal(queries.find(query => query.folder === 'stories-in-scope-qa')!.jql,
    'project in ("ITMF_INTEGRAÇÃO_DXC_MFINTA") and issuetype in (Story, Requirement) and Sprint = 4693');
  assert.match(queries.find(query => query.folder === 'weekly-test-executions-dev')!.jql,
    /resolutiondate >= "2026-10-26 00:00" AND resolutiondate <= "2026-11-06 23:59"/);
  assert.match(queries.find(query => query.folder === 'weekly-test-executions-qua')!.jql,
    /resolutiondate >= "2026-10-26 00:00" AND resolutiondate <= "2026-11-06 23:59"/);
  assert.match(queries.find(query => query.folder === 'stories-carried-over')!.jql,
    /sprint in \("ITMF_INT_DXC_2609"\) and sprint in \("ITMF_INT_DXC_2608"\)/);
});

test('separa projetos e sprints sem repetir as queries semanais', () => {
  const base = { ...sprints[0]!, currentSprintNumber: 2610, sprintStart: '2026-10-26', sprintEnd: '2026-11-06' };
  const queries = validateQueries(buildQueries([
    { ...base, project: 'Projeto Á', sprintsID: [{ id: 1 }, { id: 2 }] },
    { ...base, project: 'Projeto A', sprintsID: [{ id: 1 }] },
  ]));
  assert.equal(queries.length, 21);
  assert.equal(new Set(queries.map(query => `${query.folder}/${query.id}`)).size, 21);
  assert.equal(queries.filter(query => query.folder === 'weekly-test-executions-dev').length, 2);
});

test('rejeita destinos duplicados ou que escapam à pasta de downloads', () => {
  const query = buildQueries([{ ...sprints[0]!, sprintStart: '2026-10-26', sprintEnd: '2026-11-06' }])[0]!;
  assert.throws(() => validateQueries([query, { ...query }]));
  assert.throws(() => validateQueries([{ ...query, folder: '../outside' }]));
  assert.throws(() => validateQueries([{ ...query, id: '../outside' }]));
  assert.throws(() => validateQueries([{ ...query, jql: '' }]));
});

test('DEV e QUA usam exatamente as datas configuradas, de 00:00 a 23:59', () => {
  for (const [start, end, exclusive] of [
    ['2026-12-01', '2026-12-15', '2026-12-16'],
    ['2026-12-31', '2026-12-31', '2027-01-01'],
    ['2028-02-28', '2028-02-29', '2028-03-01'],
  ]) {
    const dates = { sprintStart: start!, sprintEnd: end! };
    for (const build of [buildDev, buildQua]) {
      const result = build('Project', dates);
      assert.ok(result.jql.includes(`resolutiondate >= "${start} 00:00" AND resolutiondate <= "${end} 23:59"`));
      assert.ok(!result.jql.includes(exclusive!));
      assert.equal(result.period.end, end);
    }
  }
});

test('cada projeto usa as próprias datas de sprints.ts nas duas consultas', () => {
  const queries = buildQueries(sprints);
  for (const project of sprints) {
    for (const environment of ['dev', 'qua']) {
      const query = queries.find(query => query.blockId === sprintBlockId(project) && query.folder === `weekly-test-executions-${environment}`)!;
      assert.ok(query.jql.includes(`resolutiondate >= "${project.sprintStart} 00:00" AND resolutiondate <= "${project.sprintEnd} 23:59"`));
    }
  }
});

test('rejeita datas ausentes, inválidas, invertidas ou texto JQL', () => {
  for (const dates of [
    { sprintStart: '', sprintEnd: '' },
    { sprintStart: '2026-02-30', sprintEnd: '2026-03-01' },
    { sprintStart: '02/12/2026', sprintEnd: '2026-12-10' },
    { sprintStart: '2026-12-10', sprintEnd: '2026-12-01' },
    { sprintStart: '2026-12-01 OR 1=1', sprintEnd: '2026-12-10' },
  ]) assert.throws(() => getSprintPeriod(dates));
});
