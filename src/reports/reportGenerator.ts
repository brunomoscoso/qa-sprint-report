import { mkdir, writeFile, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readExcelExports, type ExportData } from '../processors/excelProcessor.js';
import { buildSprintMetrics, summarizeWeeklyPoints, summarizeExport } from './sprintMetrics.js';
import { reportSettings } from '../config/report.js';
import { sprints } from '../config/sprints.js';
import { loadJiraUrl } from '../config/environment.js';
import { weeklyLinkedKeys, type WeeklyStoryVisit } from '../services/weeklyTestExecutions.js';
import { buildCarriedOverMetrics } from './carriedOverMetrics.js';
import { reportWeek, reportDate } from '../utils/reportWeek.js';
import type { QueryStatus } from '../utils/queryAttempt.js';
import { logger } from '../utils/logger.js';
import { sprintProgress } from '../utils/sprintProgress.js';
import { getQueries } from '../config/queries.js';
import { readReportSources, selectReportExports } from '../utils/reportSources.js';
import { queryBlockId, querySprintConfig, sprintBlockId } from '../utils/sprintBlock.js';

function renderProductionTable(data: ExportData, jiraUrl: string | null, metrics: ReturnType<typeof buildSprintMetrics>): string {
  const statuses = new Map([
    ['done', 'Done'], ['accepted', 'Accepted'], ['ready for production', 'Ready for Production'],
  ]);
  const issues = data.issues.filter(issue => statuses.has(issue.fields.Status?.trim().toLowerCase() ?? '') &&
    (!issue.fields.T?.trim() || issue.fields.T.trim().toLowerCase() === 'story'));
  const sprintId = /\bSprint\s*=\s*(\d+)/i.exec(data.query.jql)?.[1];
  const points = summarizeExport({ ...data, issues }).points!;
  const scopePoints = metrics.find(group => group.project === data.query.project &&
    group.source === data.query.id && group.sprintId === sprintId)?.scope.points ?? null;
  const completedPercentage = scopePoints === null || scopePoints <= 0 ? null : points * 100 / scopePoints;
  const rows = issues.map(issue => {
    const key = jiraUrl
      ? `<a class="issue-link" href="${escapeHtml(`${jiraUrl}/browse/${encodeURIComponent(issue.key)}`)}" target="_blank" rel="noopener noreferrer">${escapeHtml(issue.key)}</a>`
      : escapeHtml(issue.key);
    return `<tr><td>${key}</td><td>${escapeHtml(issue.fields.Summary)}</td><td><span class="status">${statuses.get(issue.fields.Status!.trim().toLowerCase())}</span></td><td>${number(issue.storyPoints)}</td></tr>`;
  }).join('');
  return `<section class="report-section production-stories">
    <div class="section-heading"><h3>Stories prontas para produção</h3>${sprintId ? `<span class="badge">Sprint ID ${escapeHtml(sprintId)}</span>` : ''}</div>
    <p>Stories prontas para produção${sprintId ? ` — Sprint ${escapeHtml(sprintId)}` : ""}: <b>${percentage(completedPercentage)}</b></p>
    <div class="table-scroll"><table><thead><tr><th>Story</th><th>Resumo</th><th>Estado</th><th>SP</th></tr></thead><tbody>${rows || '<tr><td colspan="4">Sem Stories em Done, Accepted ou Ready for Production nesta extração.</td></tr>'}</tbody><tfoot><tr><th colspan="3" scope="row">Total</th><td><b>${number(points)}</b></td></tr></tfoot></table></div>
    </section>`;
}

function renderCarriedOverTable(data: ExportData, jiraUrl: string | null): string {
  const metrics = buildCarriedOverMetrics(data);
  return `<section class="report-section"><h3>Stories de sprints anteriores</h3>
    <p>Sprint atual: <b>${escapeHtml(metrics.currentSprint ?? 'Por identificar')}</b></p>
    <div class="table-scroll"><table><thead><tr><th>Sprint anterior</th><th>US</th><th>SP disponíveis</th><th>US sem SP</th><th>Stories</th></tr></thead><tbody>
    ${metrics.groups.map(group => `<tr><td>${escapeHtml(group.sprint)}</td><td>${group.count}</td><td>${number(group.points)}</td><td>${group.missingPoints}</td><td class="issue-links">${group.keys.map(key => jiraUrl ? `<a class="issue-link" href="${escapeHtml(`${jiraUrl}/browse/${encodeURIComponent(key)}`)}" target="_blank" rel="noopener noreferrer">${escapeHtml(key)}</a>` : escapeHtml(key)).join(', ')}</td></tr>`).join('') || '<tr><td colspan="5">Sem Stories no ficheiro.</td></tr>'}
    </tbody><tfoot><tr><th>Total</th><td>${metrics.count}</td><td>${number(metrics.points)}</td><td>${metrics.missingPoints}</td><td></td></tr></tfoot></table></div>
    </section>`;
}

function weeklyEnvironment(data: ExportData): 'dev' | 'qua' {
  return data.query.folder === 'weekly-test-executions-qua' ? 'qua' : 'dev';
}
const isWeekly = (data: ExportData) => ['weekly-test-executions-dev', 'weekly-test-executions-qua'].includes(data.query.folder);

export async function readWeeklyStories(data: ExportData): Promise<WeeklyStoryVisit[] | null> {
  try {
    const visits = JSON.parse(await readFile(path.join(path.dirname(data.file), `${weeklyEnvironment(data)}-test-executions.json`), 'utf8'));
    if (!Array.isArray(visits) || !visits.every(visit => visit && typeof visit.key === 'string' &&
      typeof visit.url === 'string' && Array.isArray(visit.executions) &&
      visit.executions.every((te: { key?: unknown; url?: unknown } | null) => te && typeof te.key === 'string' && typeof te.url === 'string') &&
      (visit.storyPoints === null || typeof visit.storyPoints === 'number'))) return null;
    return visits;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT' || error instanceof SyntaxError) return null;
    throw error;
  }
}

async function renderWeeklyTable(data: ExportData, metrics: ReturnType<typeof buildSprintMetrics>, jiraUrl: string | null): Promise<string> {
  const visits = await readWeeklyStories(data);
  const environment = weeklyEnvironment(data).toUpperCase();
  const total = summarizeWeeklyPoints(visits, null).points;
  const scopes = metrics.filter(group => group.blockId === queryBlockId(data.query, sprints));
  const indicators = scopes.map(group => {
    const result = summarizeWeeklyPoints(visits, group.scope.points);
    return `<p>${environment === 'DEV' ? 'Validação evidências T Unitários' : 'Atividades em Ambiente QUA'} — Sprint ${escapeHtml(group.sprintId)}: <b>${percentage(result.percentage)}</b></p>`;
  }).join('');
  const link = (key: string, url?: string) => {
    const href = url || (jiraUrl ? `${jiraUrl}/browse/${encodeURIComponent(key)}` : null);
    return href ? `<a class="issue-link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(key)}</a>` : escapeHtml(key);
  };
  const linkedKeys = weeklyLinkedKeys(data.rows);
  // A lista principal vem das TEs exportadas, não das Stories encontradas.
  const rows = data.issues.flatMap(te => {
    const associated = (visits ?? []).filter(visit => visit.executions.some(execution => execution.key === te.key));
    const teUrl = associated.flatMap(visit => visit.executions).find(execution => execution.key === te.key)?.url;
    const stories = associated.filter(visit => visit.status === 'opened' &&
      ['extracted', 'missing-points'].includes(visit.fieldsStatus));
    if (stories.length) return stories.map(visit =>
      `<tr><td>${link(te.key, teUrl)}</td><td>${link(visit.key, visit.url)}</td><td>-</td><td>${visit.storyPoints === null ? '-' : number(visit.storyPoints)}</td></tr>`);
    const keys = [...linkedKeys].filter(([, executions]) => executions.includes(te.key)).map(([key]) => key);
    const detail = keys.length
      ? keys.map(key => link(key, associated.find(visit => visit.key === key)?.url)).join(', ')
      : '-';
    return [`<tr><td>${link(te.key, teUrl)}</td><td>-</td><td>${detail}</td><td>-</td></tr>`];
  });
  const incomplete = visits === null || visits.some(visit => visit.status !== 'opened' ||
    !['extracted', 'missing-points', 'not-story'].includes(visit.fieldsStatus));
  return `<section class="report-section"><h3>Atividades em Ambiente ${environment}</h3>
    <p>Total de Story Points ${environment}: <b>${number(total)}</b></p>
    ${indicators || `<p>Percentagem ${environment}: — (Story Points no âmbito indisponíveis).</p>`}
    ${incomplete ? '<p>Recolha de Story Points pendente ou incompleta.</p>' : ''}
    <div class="table-scroll"><table><thead><tr><th>TE</th><th>User story</th><th>Sem User story (Links Relacionados)</th><th>SP</th></tr></thead><tbody>${rows.join('') || '<tr><td colspan="4">Sem Test Executions nesta extração.</td></tr>'}</tbody><tfoot><tr><th colspan="3" scope="row">Total</th><td><b>${total === null ? '-' : number(total)}</b></td></tr></tfoot></table></div></section>`;
}

export const escapeHtml = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g,
  char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const number = (value: number | null) => value === null ? 'Por definir' : value.toLocaleString('pt-PT', { maximumFractionDigits: 2 });
const percentage = (value: number | null) => value === null ? '—' : `${number(value)}%`;
export async function renderReport(exports: ExportData[], runName: string, outputDirectory: string,
  statuses: QueryStatus[] = [], warnings: string[] = [], now = new Date(),
  configuredSprints = sprints): Promise<string> {
  const jiraUrl = process.env.JIRA_URL?.trim() ? loadJiraUrl() : null;
  const metrics = buildSprintMetrics(exports, now);
  const summaries = metrics.map(group => ({ group, html: `<section class="sprint-summary">
    <div class="section-heading"><h3>Âmbito e cobertura de testes</h3><span class="badge">Sprint ID ${escapeHtml(group.sprintId)}</span></div>
    <div class="cards"><div class="card"><span>US no âmbito Q&amp;T</span><strong>${number(group.scope.count)}</strong></div><div class="card"><span>Story Points no âmbito</span><strong>${number(group.scope.points)}</strong></div><div class="card accent"><span>Total de GTRs</span><strong>${group.gtrAssociations === null ? '—' : number(group.gtrAssociations)}</strong></div></div>
    <div class="table-scroll"><table class="summary"><thead><tr><th>Sprint</th><th>Indicador</th><th>User stories / requisitos</th><th>Story Points</th><th>Percentagem de SP</th></tr></thead><tbody>
    <tr><td>${escapeHtml(group.currentSprint?.currentSprintNumber ?? 'Por definir')}</td><td>Stories — in Scope QA</td><td>${number(group.scope.count)}</td><td>${number(group.scope.points)}</td><td><b>${percentage(group.storyPercentage)}</b></td></tr>
    <tr><td>${escapeHtml(group.currentSprint?.currentSprintNumber ?? 'Por definir')}</td><td>Stories with tests</td><td>${number(group.withTests.count)}</td><td>${number(group.withTests.points)}</td><td><b class="positive">${percentage(group.withTestsPercentage)}</b></td></tr>
    <tr><td>${escapeHtml(group.currentSprint?.currentSprintNumber ?? 'Por definir')}</td><td>Stories without tests</td><td>${number(group.withoutTests.count)}</td><td>${number(group.withoutTests.points)}</td><td><b>${percentage(group.withoutTestsPercentage)}</b></td></tr></tbody></table></div>
    </section>` }));
  const template = await readFile(new URL('./template.html', import.meta.url), 'utf8');
  const blocks = new Map(configuredSprints.map(config => [sprintBlockId(config), { project: config.project.trim(), config: config as typeof sprints[number] | undefined }]));
  for (const data of exports) {
    const id = queryBlockId(data.query, configuredSprints);
    if (!blocks.has(id)) blocks.set(id, { project: data.query.project, config: querySprintConfig(data.query, configuredSprints) });
  }
  const choices = [...blocks].map(([id, { project, config }]) => `<label class="project-choice"><input type="checkbox" data-project-toggle value="${escapeHtml(id)}" checked aria-controls="report-content"><span>${escapeHtml(project)}${config ? ` — Sprint ${escapeHtml(config.currentSprintNumber)}` : ''}</span></label>`).join('');
  const sections = (await Promise.all([...blocks].map(async ([id, { project, config }]) => {
    const progress = config ? sprintProgress(config, now) : null;
    const progressHtml = progress ? `<div class="sprint-details">Sprint: ${reportDate(progress.start)} a ${reportDate(progress.end)}<br><span aria-hidden="true" style="font-size:14px;line-height:1;vertical-align:middle;color:${progress.percentage === 100 ? '#00875a' : '#d9a400'}">●</span> <b>Sprint a ${progress.percentage}%</b> · Em ${reportDate(progress.reportDate)}</div>` : '';
    const projectExports = exports.filter(data => queryBlockId(data.query, configuredSprints) === id);
    const projectSummaries = summaries.filter(item => item.group.blockId === id);
    const production = projectExports.filter(data => data.query.folder === 'stories-ready-for-production');
    const renderedProduction = new Set<ExportData>();
    const sprintSections = projectSummaries.map(({ group, html }) => {
      const matching = production.filter(data => data.query.id === group.source);
      matching.forEach(data => renderedProduction.add(data));
      return `<div class="sprint-group" data-sprint="${escapeHtml(group.sprintId)}">${html}${matching.map(data => renderProductionTable(data, jiraUrl, metrics)).join('')}</div>`;
    }).join('');
    const otherProduction = production.filter(data => !renderedProduction.has(data)).map(data => renderProductionTable(data, jiraUrl, metrics)).join('');
    const weekly = (await Promise.all(projectExports.filter(isWeekly).map(data => renderWeeklyTable(data, metrics, jiraUrl)))).join('');
    const carried = projectExports.filter(data => data.query.folder === 'stories-carried-over').map(data => renderCarriedOverTable(data, jiraUrl)).join('');
    const queries = projectExports.length ? `<footer class="query-list" data-query-list hidden><h2>Queries utilizadas</h2>${projectExports.map(data =>
      `<article><h3>${escapeHtml(data.query.folder)}</h3><pre>${escapeHtml(data.query.jql)}</pre></article>`).join('')}</footer>` : '';
    const content = sprintSections + otherProduction + weekly + carried + queries;
    return `<article class="panel project-report" data-project="${escapeHtml(id)}">
      <div class="project-heading"><table class="project-heading-layout" role="presentation"><tbody><tr><td class="project-title"><span class="eyebrow">SPRINT FOLLOW-UP</span><h2>${escapeHtml(project)}</h2>${config ? `<p>Sprint ${escapeHtml(config.currentSprintNumber)}</p>` : ''}</td><td class="project-sprint" align="right">${progressHtml}</td></tr></tbody></table></div>
      <div class="project-content">${content || '<p>Sem dados disponíveis nesta extração.</p>'}</div>
    </article>`;
  }))).join('');
  const values: Record<string, string> = {
    DASHBOARD_LINKS: reportSettings.dashboards.length ? `<section class="panel dashboard-links" aria-labelledby="dashboard-links-title"><h2 id="dashboard-links-title">Links de Acesso Dashboard</h2>
      <table aria-label="Links dos dashboards"><thead><tr><th scope="col">Descrição</th><th scope="col">Link de Acesso</th></tr></thead><tbody>${reportSettings.dashboards.map(dashboard => {
        const href = jiraUrl && dashboard.pageId.trim() ? `${jiraUrl}/secure/Dashboard.jspa?selectPageId=${encodeURIComponent(dashboard.pageId.trim())}` : null;
        return `<tr><th scope="row">${escapeHtml(dashboard.description)}</th><td>${href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(href)}</a>` : '-'}</td></tr>`;
      }).join('')}</tbody></table></section>` : '',
    WEEKLY_INTRO: (() => {
      const period = reportWeek(reportSettings.weeklyPeriod, now);
      return `<section class="panel weekly-intro"><div class="weekly-title" contenteditable="true" role="textbox" aria-label="Título e período do relatório semanal"><strong>QA WEEKLY REPORT | INTEGRAÇÃO — ${reportDate(period.start)} a ${reportDate(period.end)}</strong></div><div class="weekly-notes" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Informações do relatório semanal"></div></section>`;
    })(),
    PROJECT_CHOICES: choices,
    EXECUTIVE_SUMMARY: `<section class="panel executive-summary"><h2>Resumo Executivo</h2>${[
      ['highlights', 'Destaques da Semana', 'Adicionar destaque'],
      ['attention', 'Pontos de Atenção', 'Adicionar ponto de atenção'],
    ].map(([id, title, action]) => `<section class="executive-group" data-executive-group="${id}"><h3>${title}</h3><div data-executive-items><div class="executive-item"><div class="executive-text" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${title}"></div><button type="button" data-remove-executive data-email-control aria-label="Remover" title="Remover"></button></div></div><button type="button" data-add-executive data-email-control aria-label="${action}" title="${action}">+</button></section>`).join('')}</section>`,
    EXECUTIVE_SCRIPT: await readFile(new URL('./executiveSummary.js', import.meta.url), 'utf8'),
    NOTES_SCRIPT: await readFile(new URL('./reportNotes.js', import.meta.url), 'utf8'),
    RISKS: `<section class="panel risks-summary"><h2>Riscos e Mitigações</h2><div class="table-scroll"><table><thead><tr><th>Risco</th><th>Mitigação</th></tr></thead><tbody data-risk-items><tr><td><div class="risk-text" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Risco"></div></td><td><div class="risk-edit"><div class="risk-text" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Mitigação"></div><button type="button" data-remove-risk data-email-control aria-label="Remover" title="Remover"></button></div></td></tr></tbody></table></div><button type="button" data-add-risk data-email-control aria-label="Adicionar risco" title="Adicionar risco">+</button></section>`,
    PROJECT_SCRIPT: await readFile(new URL('./projectSelection.js', import.meta.url), 'utf8'),
    EMAIL_SCRIPT: await readFile(new URL('./emailClipboard.js', import.meta.url), 'utf8'),
    RUN: escapeHtml(runName), COUNT: String(exports.length), SECTIONS:
      (warnings.length ? `<section class="panel"><h2>Relatório parcial</h2><p>Algumas fontes não puderam ser lidas. Os restantes dados estão disponíveis.</p><ul>${warnings.map(warning => `<li>${escapeHtml(warning)}</li>`).join('')}</ul></section>` : '') +
      (sections || '<section class="panel">Exportação do âmbito QA indisponível.</section>'),
  };
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name] ?? '');
}

export async function generateReport(runDirectory: string, runWarnings: string[] = []): Promise<string> {
  const generatedAt = new Date();
  const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
  const files = await readdir(runDirectory, { recursive: true });
  const warnings: string[] = [...runWarnings, ...files.filter(file => /\.xls$/i.test(file)).map(file => `${file}: formato .xls não suportado.`)];
  const sources = await readReportSources(runDirectory, getQueries());
  const exports = selectReportExports(await readExcelExports(runDirectory, message => warnings.push(message)),
    sources, message => warnings.push(message));
  const statuses: QueryStatus[] = [];
  for (const file of files.filter(file => path.basename(file) === 'status.json')) {
    try { statuses.push(JSON.parse(await readFile(path.join(runDirectory, file), 'utf8'))); }
    catch { warnings.push(`${file}: estado da consulta indisponível.`); }
  }
  for (const warning of warnings) logger.warn(warning);
  const directory = path.join(projectRoot, 'output', 'current');
  await mkdir(directory, { recursive: true });
  const report = path.join(directory, 'report.html');
  await writeFile(report, await renderReport(exports, path.basename(runDirectory), directory, statuses, warnings, generatedAt), 'utf8');
  await writeFile(path.join(directory, 'report.json'), JSON.stringify({
    run: path.basename(runDirectory), generatedAt: generatedAt.toISOString(), settings: reportSettings, statuses, warnings, metrics: buildSprintMetrics(exports, generatedAt), exports,
    devStories: await weeklyResults(exports, 'dev'),
    quaStories: await weeklyResults(exports, 'qua'),
    carriedOver: exports.filter(data => data.query.folder === 'stories-carried-over').map(buildCarriedOverMetrics),
  }, null, 2), 'utf8');
  return report;
}

async function weeklyResults(exports: ExportData[], environment: 'dev' | 'qua') {
  const metrics = buildSprintMetrics(exports);
  return Promise.all(exports.filter(data => data.query.folder === `weekly-test-executions-${environment}`).map(async data => {
    const visits = await readWeeklyStories(data);
    return { query: data.query, visits, points: summarizeWeeklyPoints(visits, null).points,
      percentages: metrics.filter(group => group.blockId === queryBlockId(data.query, sprints))
        .map(group => ({ sprintId: group.sprintId, ...summarizeWeeklyPoints(visits, group.scope.points) })) };
  }));
}
