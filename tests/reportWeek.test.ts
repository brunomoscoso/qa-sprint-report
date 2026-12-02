import assert from 'node:assert/strict';
import test from 'node:test';
import { reportWeek, reportDate } from '../src/utils/reportWeek.js';

test('período automático cobre segunda a sexta, incluindo mudanças de mês e ano', () => {
  assert.deepEqual(reportWeek(null, new Date('2026-12-02T12:00:00Z')), { start: '2026-11-30', end: '2026-12-04' });
  assert.deepEqual(reportWeek(null, new Date('2026-12-06T12:00:00Z')), { start: '2026-11-30', end: '2026-12-04' });
  assert.deepEqual(reportWeek(null, new Date('2027-01-01T12:00:00Z')), { start: '2026-12-28', end: '2027-01-01' });
  assert.deepEqual(reportWeek(null, new Date('2026-06-07T23:30:00Z')), { start: '2026-06-08', end: '2026-06-12' });
});

test('período manual substitui o automático e valida datas', () => {
  const manual = { start: '2026-11-23', end: '2026-11-27' };
  assert.deepEqual(reportWeek(manual), manual);
  assert.equal(reportDate(manual.start), '23/11/2026');
  assert.throws(() => reportWeek({ start: '2026-02-30', end: '2026-03-01' }));
  assert.throws(() => reportWeek({ start: manual.end, end: manual.start }));
});
