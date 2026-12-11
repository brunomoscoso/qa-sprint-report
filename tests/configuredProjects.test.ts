import assert from 'node:assert/strict';
import test from 'node:test';
import { buildQueries } from '../src/queries/registry.js';
import { validateQueries } from '../src/config/queries.js';

const complete = {
  project: 'Project', sprint: 'TEAM', sprintsID: [{ id: 123 }],
  currentSprintNumber: 2701, previousSprintNumber: 2612,
  sprintStart: '2026-12-01', sprintEnd: '2026-12-15',
};

test('aceita identificadores de texto em todos os projetos', () => {
  const projects = ['Projeto A', 'Projeto B', 'Projeto C'].map(project => ({ ...complete,
    project, currentSprintNumber: '2612_01', previousSprintNumber: '2611_03' }));
  const queries = validateQueries(buildQueries(projects));
  assert.equal(queries.length, 24);
  for (const project of projects) {
    const carried = queries.find(query => query.project === project.project && query.folder === 'stories-carried-over')!;
    assert.ok(carried.jql.includes('sprint in ("TEAM_2612_01") and sprint in ("TEAM_2611_03")'));
  }
});

test('executa apenas projetos completos numa configuração mista', () => {
  const incomplete = Object.keys(complete).map(field => ({ ...complete, [field]: undefined }));
  const queries = validateQueries(buildQueries([
    {}, null, ...incomplete, { ...complete, project: ' ' },
    { ...complete, sprintsID: [] }, { ...complete, sprintsID: [{ id: 0 }] },
    { ...complete, currentSprintNumber: 0 }, { ...complete, previousSprintNumber: 2701 },
    { ...complete, sprintStart: 'YYYY-MM-DD' },
    { ...complete, sprintEnd: '2026-11-30' }, complete,
  ]));
  assert.deepEqual(queries, buildQueries([complete]));
  assert.equal(queries.length, 8);
});

test('sem projetos completos não executa consultas e explica a configuração em falta', () => {
  const queries = buildQueries([{}, { project: 'Por preencher' }]);
  assert.deepEqual(queries, []);
  assert.throws(() => validateQueries(queries), /Nenhum projeto completo/);
});
