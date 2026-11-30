import { mkdir, writeFile, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readExcelExports, type ExportData } from '../processors/excelProcessor.js';
import { buildSprintMetrics, summarizeWeeklyPoints } from './sprintMetrics.js';
import { reportSettings } from '../config/report.js';
import type { WeeklyStoryVisit } from '../services/weeklyTestExecutions.js';
import { buildCarriedOverMetrics } from './carriedOverMetrics.js';

function renderCarriedOverTable(data: ExportData): string {
  const metrics = buildCarriedOverMetrics(data);
  return `<section class="panel"><h2>Stories de sprints anteriores — ${escapeHtml(metrics.project)}</h2>
    <p>Sprint atual: <b>${escapeHtml(metrics.currentSprint ?? 'Por identificar')}</b> — maior número entre as sprints da query, independentemente da ordem (excluída do agrupamento).</p>
    <div class="table-scroll"><table><thead><tr><th>Sprint anterior</th><th>US</th><th>SP disponíveis</th><th>US sem SP</th><th>Stories</th></tr></thead><tbody>
    ${metrics.groups.map(group => `<tr><td>${escapeHtml(group.sprint)}</td><td>${group.count}</td><td>${number(group.points)}</td><td>${group.missingPoints}</td><td>${escapeHtml(group.keys.join(', '))}</td></tr>`).join('') || '<tr><td colspan="5">Sem Stories no ficheiro.</td></tr>'}
    </tbody><tfoot><tr><th>Total</th><td>${metrics.count}</td><td>${number(metrics.points)}</td><td>${metrics.missingPoints}</td><td></td></tr></tfoot></table></div>
    <p><small>Fonte: ficheiro da query <code>stories-carried-over</code>. Cada key conta uma vez. Atribuímos cada Story à sprint anterior mais antiga da lista, na mesma sequência de nomes: o menor número de sprint inferior ao da sprint atual guardada na extração, independentemente da ordem no ficheiro. A sprint atual e as futuras são excluídas. Sem sprint anterior reconhecida, a Story fica em “Sprint anterior por identificar”. Somam-se os SP disponíveis; valores ausentes ou contraditórios são indicados em “US sem SP”.</small></p>
    <p><small>O total cobre apenas o ficheiro exportado. A query atual exige pertença à sprint atual e à outra sprint configurada; Stories fora desse filtro não estão incluídas.</small></p>
    </section>`;
}

function weeklyEnvironment(data: ExportData): 'dev' | 'qua' {
  return data.query.folder === 'weekly-test-executions-qua' ? 'qua' : 'dev';
}
const isWeekly = (data: ExportData) => ['weekly-test-executions-dev', 'weekly-test-executions-qua'].includes(data.query.folder);

export async function readWeeklyStories(data: ExportData): Promise<WeeklyStoryVisit[] | null> {
  try {
    return JSON.parse(await readFile(path.join(path.dirname(data.file), `${weeklyEnvironment(data)}-test-executions.json`), 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

async function renderWeeklyTable(data: ExportData, metrics: ReturnType<typeof buildSprintMetrics>): Promise<string> {
  const visits = await readWeeklyStories(data);
  const environment = weeklyEnvironment(data).toUpperCase();
  const total = summarizeWeeklyPoints(visits, null).points;
  const scopes = metrics.filter(group => group.project === data.query.project);
  const indicators = scopes.map(group => {
    const result = summarizeWeeklyPoints(visits, group.scope.points);
    return `<p>${environment === 'DEV' ? 'Validação evidências T Unitários' : 'Atividades em Ambiente QUA'} — Sprint ${escapeHtml(group.sprintId)}: <b>${percentage(result.percentage)}</b> (${number(result.points)} × 100 / ${number(result.scopePoints)})</p>`;
  }).join('');
  const rows = (visits ?? []).filter(visit => visit.status === 'opened' &&
    ['extracted', 'missing-points'].includes(visit.fieldsStatus)).flatMap(visit =>
    visit.executions.map(te => `<tr><td><a href="${escapeHtml(te.url)}">${escapeHtml(te.key)}</a></td><td><a href="${escapeHtml(visit.url)}">${escapeHtml(visit.key)}</a></td><td>${number(visit.storyPoints)}</td></tr>`));
  const incomplete = visits === null || visits.some(visit => visit.status !== 'opened' ||
    !['extracted', 'missing-points', 'not-story'].includes(visit.fieldsStatus));
  return `<section class="panel"><h2>Atividades em Ambiente ${environment} — ${escapeHtml(data.query.project)}</h2>
    <p>Total de Story Points ${environment}: <b>${number(total)}</b></p>
    ${indicators || `<p>Percentagem ${environment}: — (Story Points no âmbito indisponíveis).</p>`}
    <p><small><b>Como é calculado:</b> soma dos SP das linhas da tabela ${environment} × 100 / Story Points no âmbito do mesmo projeto e sprint. As TEs e os links vêm do ficheiro da query <code>${escapeHtml(data.query.folder)}</code>; os pontos são lidos no Jira apenas nos links confirmados como Story. Cada associação TE/Story conta uma vez; uma Story associada a duas TEs conta nas duas linhas. O âmbito vem da query <code>stories-in-scope-qa</code> (ou da exportação antiga equivalente <code>stories-by-sprint</code>). Sem recolha completa, com pontos de Stories por definir ou âmbito ausente/zero, a percentagem aparece como —.</small></p>
    ${incomplete ? '<p>Recolha de Story Points pendente ou incompleta.</p>' : ''}
    <div class="table-scroll"><table><thead><tr><th>TE</th><th>User story</th><th>SP</th></tr></thead><tbody>${rows.join('') || '<tr><td colspan="3">Sem stories confirmadas.</td></tr>'}</tbody></table></div></section>`;
}

export const escapeHtml = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g,
  char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const number = (value: number | null) => value === null ? 'Por definir' : value.toLocaleString('pt-PT', { maximumFractionDigits: 2 });
const percentage = (value: number | null) => value === null ? '—' : `${number(value)}%`;
export async function renderReport(exports: ExportData[], runName: string, outputDirectory: string): Promise<string> {
  const metrics = buildSprintMetrics(exports);
  const sections = metrics.map(group => `<section class="panel">
    <div class="section-heading"><div><span class="eyebrow">SPRINT FOLLOW-UP</span><h2>${escapeHtml(group.project)}</h2></div><span class="badge">Sprint ID ${escapeHtml(group.sprintId)}</span></div>
    <div class="metadata"><div><span>Data de entrega</span><b>${escapeHtml(reportSettings.deliveryDate ?? 'Por definir')}</b></div><div><span>Start date</span><b>${escapeHtml(reportSettings.sprintStart ?? 'Por definir')}</b></div><div><span>End date</span><b>${escapeHtml(reportSettings.sprintEnd ?? 'Por definir')}</b></div><div><span>Duração / dias decorridos</span><b>Por definir</b></div></div>
    <div class="cards"><div class="card"><span>US no âmbito Q&amp;T</span><strong>${number(group.scope.count)}</strong></div><div class="card"><span>Story Points no âmbito</span><strong>${number(group.scope.points)}</strong></div><div class="card accent"><span>GTRs únicos ligados</span><strong>${group.gtrs === null ? '—' : group.gtrs.length}</strong></div></div>
    <div class="table-scroll"><table class="summary"><thead><tr><th>Indicador</th><th>User stories / requisitos</th><th>Story Points</th><th>Percentagem de SP</th></tr></thead><tbody>
    <tr><td>Stories — in Scope QA</td><td>${number(group.scope.count)}</td><td>${number(group.scope.points)}</td><td><b>${percentage(group.storyPercentage)}</b><br><small>SP de Stories × 100 / (SP de Stories + SP de Features). Fonte: <code>stories-percent-story-points</code>, separada pelo tipo da issue; Requirements excluídos. Valores: ${number(group.stories.points)} × 100 / (${number(group.stories.points)} + ${number(group.features.points)}).</small></td></tr>
    <tr><td>Stories with tests</td><td>${number(group.withTests.count)}</td><td>${number(group.withTests.points)}</td><td><b class="positive">${percentage(group.withTestsPercentage)}</b><br><small>SP da query <code>stories-with-tests</code> × 100 / Story Points no âmbito. Valores: ${number(group.withTests.points)} × 100 / ${number(group.scope.points)}.</small></td></tr>
    <tr><td>Stories without tests</td><td>${number(group.withoutTests.count)}</td><td>${number(group.withoutTests.points)}</td><td><b>${percentage(group.withoutTestsPercentage)}</b><br><small>SP da query <code>stories-without-tests</code> × 100 / Story Points no âmbito. Valores: ${number(group.withoutTests.points)} × 100 / ${number(group.scope.points)}.</small></td></tr></tbody></table></div>
    <p><small><b>Origem do âmbito:</b> <code>${escapeHtml(group.scopeSource)}</code>, para este projeto e sprint. Nas queries de sprint, cada issue conta uma vez e somam-se os SP disponíveis. Sem dados para o cálculo ou com denominador zero, a percentagem aparece como —.</small></p>
    </section>`).join('');
  const template = await readFile(new URL('./template.html', import.meta.url), 'utf8');
  const weeklySections = (await Promise.all(exports.filter(isWeekly).map(data => renderWeeklyTable(data, metrics)))).join('');
  const carriedSections = exports.filter(data => data.query.folder === 'stories-carried-over').map(renderCarriedOverTable).join('');
  const queries = exports.map(data => `<article><h3>${escapeHtml(data.query.folder)}</h3><pre>${escapeHtml(data.query.jql)}</pre></article>`).join('');
  const values: Record<string, string> = {
    EMAIL_SCRIPT: await readFile(new URL('./emailClipboard.js', import.meta.url), 'utf8'),
    RUN: escapeHtml(runName), COUNT: String(exports.length), SECTIONS: sections + weeklySections + carriedSections || '<section class="panel">Exportação do âmbito QA indisponível.</section>',
    QUERIES: queries,
  };
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name] ?? '');
}

export async function generateReport(runDirectory: string): Promise<string> {
  const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
  const files = await readdir(runDirectory, { recursive: true });
  if (files.some(file => /\.xls$/i.test(file))) throw new Error('Esta execução contém .xls; o leitor atual suporta apenas .xlsx.');
  const exports = await readExcelExports(runDirectory);
  const directory = path.join(projectRoot, 'output', 'current');
  await mkdir(directory, { recursive: true });
  const report = path.join(directory, 'report.html');
  await writeFile(report, await renderReport(exports, path.basename(runDirectory), directory), 'utf8');
  await writeFile(path.join(directory, 'report.json'), JSON.stringify({
    run: path.basename(runDirectory), settings: reportSettings, metrics: buildSprintMetrics(exports), exports,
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
      percentages: metrics.filter(group => group.project === data.query.project)
        .map(group => ({ sprintId: group.sprintId, ...summarizeWeeklyPoints(visits, group.scope.points) })) };
  }));
}
