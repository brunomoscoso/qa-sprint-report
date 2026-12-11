import assert from 'node:assert/strict';
import test from 'node:test';
import { sprintProgress } from '../src/utils/sprintProgress.js';
import { renderReport } from '../src/reports/reportGenerator.js';
import { sprints } from '../src/config/sprints.js';
import { reportDate } from '../src/utils/reportWeek.js';

test('calcula dias corridos e limita o progresso antes e depois da sprint', () => {
  const dates = { sprintStart: '2026-12-01', sprintEnd: '2026-12-11' };
  for (const [date, expected] of [['2026-11-30', 0], ['2026-12-01', 0], ['2026-12-06', 50], ['2026-12-09', 80], ['2026-12-11', 100], ['2026-12-20', 100]] as const) {
    assert.equal(sprintProgress(dates, new Date(`${date}T12:00:00Z`)).percentage, expected);
  }
  assert.equal(sprintProgress({ sprintStart: '2026-12-11', sprintEnd: '2026-12-11' }, new Date('2026-12-11T00:00:00Z')).percentage, 100);
  assert.throws(() => sprintProgress({ sprintStart: '2026-12-11', sprintEnd: '2026-12-01' }));
});

test('usa o dia em Lisboa e ignora mudanças de horário na duração', () => {
  const result = sprintProgress({ sprintStart: '2026-03-28', sprintEnd: '2026-03-30' }, new Date('2026-03-29T23:30:00Z'));
  assert.equal(result.reportDate, '2026-03-30');
  assert.equal(result.durationDays, 2);
  assert.equal(result.percentage, 100);
});

test('mostra o período e progresso de cada projeto na data do relatório', async () => {
  const now = new Date('2026-12-11T12:00:00Z');
  const html = await renderReport([], 'test', '.', [], [], now);
  for (const config of sprints) {
    const progress = sprintProgress(config, now);
    assert.ok(html.includes(`<span>Início da sprint</span><strong>${reportDate(config.sprintStart)}</strong>`));
    assert.ok(html.includes(`<span>Fim da sprint</span><strong>${reportDate(config.sprintEnd)}</strong>`));
    assert.ok(html.includes(`Sprint a ${progress.percentage}%`));
  }
  assert.ok(html.includes('<small>Em 11/12/2026</small>'));
});
