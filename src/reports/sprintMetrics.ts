import type { ExportData } from '../processors/excelProcessor.js';
import { buildJql as buildScopeJql } from '../queries/stories-in-scope-qa/query.js';
import type { WeeklyStoryVisit } from '../services/weeklyTestExecutions.js';
import { sprints } from '../config/sprints.js';
import { sprintProgress } from '../utils/sprintProgress.js';
import { queryBlockId, querySprintConfig } from '../utils/sprintBlock.js';

export function summarizeWeeklyPoints(visits: WeeklyStoryVisit[] | null, scopePoints: number | null) {
  const complete = visits !== null && visits.every(visit => visit.status === 'opened' &&
    ['extracted', 'not-story'].includes(visit.fieldsStatus));
  // Cada associação TE/Story corresponde a uma linha da tabela semanal.
  const points = complete ? visits.reduce((sum, visit) => sum +
    (visit.fieldsStatus === 'extracted' ? (visit.storyPoints ?? 0) * visit.executions.length : 0), 0) : null;
  return { points, scopePoints,
    percentage: points === null || scopePoints === null || scopePoints <= 0 ? null : points * 100 / scopePoints };
}

export function summarizeExport(data: ExportData | undefined) {
  if (!data) return { count: null, points: null, missingPoints: null, gtrs: [] as string[] };
  const missing = data.issues.filter(issue => issue.storyPoints === null).length;
  return { count: data.issues.length,
    points: data.issues.reduce((sum, issue) => sum + (issue.storyPoints ?? 0), 0),
    missingPoints: missing, gtrs: [...new Set(data.issues.flatMap(issue => issue.gtrKeys))].sort() };
}

export function buildSprintMetrics(exports: ExportData[], now = new Date()) {
  const groups = new Map<string, ExportData>();
  for (const data of exports) {
    if (['stories-in-scope-qa', 'stories-by-sprint', 'stories-percent-story-points',
      'stories-with-tests', 'stories-without-tests'].includes(data.query.folder)) {
      const key = JSON.stringify([data.query.project, data.query.id]);
      if (!groups.has(key) || data.query.folder === 'stories-in-scope-qa') groups.set(key, data);
    }
  }
  return [...groups.values()].map(base => {
    const find = (folder: string) => exports.find(data => data.query.folder === folder &&
      data.query.project === base.query.project && data.query.id === base.query.id);
    const candidateScope = find('stories-in-scope-qa');
    const sprintId = /\bSprint\s*=\s*(\d+)/i.exec(base.query.jql)?.[1];
    // Só reutiliza uma exportação antiga se a JQL corresponder ao âmbito atual.
    const expectedScopeJql = sprintId ? buildScopeJql(base.query.project, Number(sprintId)) : null;
    const legacyScope = find('stories-by-sprint');
    const explicitScope = [candidateScope, legacyScope].find(data => data && data.query.jql === expectedScopeJql);
    const coverageBase = summarizeExport(explicitScope);
    const allTypes = find('stories-percent-story-points');
    const byType = (type: string) => summarizeExport(allTypes?.headers.includes('T') ? {
      ...allTypes, issues: allTypes.issues.filter(issue => issue.fields.T?.trim().toLowerCase() === type),
    } : undefined);
    const stories = byType('story');
    const features = byType('feature');
    const storyFeaturePoints = stories.points === null || features.points === null ? null : stories.points + features.points;
    const storyPercentage = storyFeaturePoints === null || storyFeaturePoints === 0 || stories.points === null
      ? null : stories.points / storyFeaturePoints * 100;
    const scope = summarizeExport(explicitScope);
    const scopeSource = explicitScope?.query.folder ?? 'Nova extração do âmbito QA necessária';
    const withTests = summarizeExport(find('stories-with-tests'));
    const withoutTests = summarizeExport(find('stories-without-tests'));
    const gtrSource = find('stories-with-tests') ?? find('gtr-with-tests');
    const percent = (points: number | null) => points === null || coverageBase.points === null || coverageBase.points === 0
      ? null : points / coverageBase.points * 100;
    const configured = querySprintConfig(base.query, sprints);
    return {
      blockId: queryBlockId(base.query, sprints),
      sprintProgress: configured ? sprintProgress(configured, now) : null,
      currentSprint: configured ? { currentSprint: `${configured.sprint}_${configured.currentSprintNumber}`,
        sprintPrefix: configured.sprint, currentSprintNumber: configured.currentSprintNumber } : null,
      project: base.query.project, sprintId: /\bSprint\s*=\s*(\d+)/i.exec(base.query.jql)?.[1] ?? 'Não identificado',
      sprintNames: [...new Set(base.issues.flatMap(issue => (issue.fields.Sprint ?? '').split(',').map(value => value.trim()).filter(Boolean)))],
      scope, scopeSource, coverageBase, stories, features, storyPercentage, withTests, withoutTests, withTestsPercentage: percent(withTests.points),
      withoutTestsPercentage: percent(withoutTests.points),
      gtrs: gtrSource ? summarizeExport(gtrSource).gtrs : null,
      gtrAssociations: gtrSource ? gtrSource.issues.reduce((sum, issue) => sum + issue.gtrKeys.length, 0) : null,
      source: base.query.id,
    };
  });
}

export const summarizeDevPoints = summarizeWeeklyPoints;
