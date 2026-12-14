import { loadSettings, projectRoot } from './config/environment.js';
import { getQueries, validateQueries } from './config/queries.js';
import { createBrowserSession } from './auth/microsoftAuth.js';
import { executeJql } from './services/jiraSearch.js';
import { ensureRequiredColumns } from './services/jiraColumns.js';
import { downloadTestRuns } from './services/fileDownload.js';
import { createRunDirectory } from './utils/runDirectory.js';
import { generateReport } from './reports/reportGenerator.js';
import { visitWeeklyTestExecutions } from './services/weeklyTestExecutions.js';
import { logger } from './utils/logger.js';
import { openReport } from './utils/openReport.js';
import { selectQueries } from './utils/querySelection.js';
import { runQueryAttempt } from './utils/queryAttempt.js';
import { readExcelExports } from './processors/excelProcessor.js';
import { readReportSources, writeReportSources } from './utils/reportSources.js';
import { accessGitHub } from './services/githubAccess.js';

const queryLabels: Record<string, string> = {
  'stories-in-scope-qa': 'Âmbito QA',
  'stories-percent-story-points': 'Story Points',
  'stories-with-tests': 'Stories com testes',
  'stories-without-tests': 'Stories sem testes',
  'stories-ready-for-production': 'Stories prontas para produção',
  'stories-carried-over': 'Stories transitadas',
  'weekly-test-executions-dev': 'Testes DEV',
  'weekly-test-executions-qua': 'Testes QUA',
};

async function main(): Promise<void> {
  const configured = validateQueries(getQueries());
  const { queries, list } = selectQueries(configured, process.argv.slice(2));
  if (list) {
    for (const query of queries) logger.info(`${query.folder} | ${query.project} | ${query.id}`);
    return;
  }
  const settings = loadSettings();
  const started = Date.now();
  logger.info(`QA Sprint Report | ${new Set(queries.map(query => query.project)).size} projeto(s) | ${queries.length} consultas`);
  const directory = await createRunDirectory(projectRoot, true);
  const sources = (queries.length === configured.length ? [] : await readReportSources(directory, configured)).filter(query =>
    !queries.some(selected => selected.folder === query.folder && selected.id === query.id));
  // Consultas selecionadas só voltam ao relatório depois de produzir dados nesta execução.
  await writeReportSources(directory, sources);
  let session: Awaited<ReturnType<typeof createBrowserSession>> | undefined;
  let completed = 0;
  let failed = 0;
  const runWarnings: string[] = [];
  try {
  try {
    session = await createBrowserSession(settings.authIssue, settings);
    for (const [index, query] of queries.entries()) {
      const label = `${query.project} | ${queryLabels[query.folder] ?? query.folder}`;
      logger.info(`[${index + 1}/${queries.length}] ${label}`);
      try {
        const status = await runQueryAttempt(directory, query, async (queryDirectory, dataReady) => {
          // Uma página por tentativa evita reutilizar menus ou páginas em erro.
          const page = await session!.page.context().newPage();
          let stage = 'Pesquisa JQL';
          try {
            await executeJql(page, query, settings);
            stage = 'Configuração das colunas';
            await ensureRequiredColumns(page, settings);
            stage = 'Download Excel';
            const file = await downloadTestRuns(page, query.id, queryDirectory, settings);
            stage = 'Leitura do Excel';
            await readExcelExports(file);
            dataReady();
            if (query.folder === 'weekly-test-executions-dev' || query.folder === 'weekly-test-executions-qua') {
              stage = 'Extração de Story Points';
              await visitWeeklyTestExecutions(page, file, settings, query.folder === 'weekly-test-executions-dev' ? 'dev' : 'qua');
            }
          } catch (error) {
            throw new Error(`${stage}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
          } finally { await page.close().catch(() => {}); }
        }, { maxAttempts: 3, onRetry: (attempt, total, error) => {
          logger.warn(`${label} | Nova tentativa ${attempt}/${total} | ${error.split('\n')[0]}`);
          logger.debug(error);
        } });
        if (status.status !== 'failed') {
          sources.push(query);
          await writeReportSources(directory, sources);
        }
        if (status.status === 'complete') completed++;
        else {
          failed++;
          const impact = status.status === 'partial' ? 'Extração parcial; Excel disponível.'
            : 'Consulta omitida do relatório; não foram usados dados anteriores.';
          runWarnings.push(`${label} | ${impact}`);
          logger.warn(`${label} | ${status.error?.split('\n')[0]} | ${impact}`);
          logger.info(`JQL | ${query.jql}`);
          logger.debug(status.error ?? '');
        }
      } catch (error) {
        failed++;
        const message = `${label}: ${error instanceof Error ? error.message : 'Erro desconhecido.'}`;
        runWarnings.push(message);
        logger.error(message);
        logger.info(`JQL | ${query.jql}`);
      }
    }
  } catch (error) {
    failed = queries.length - completed;
    runWarnings.push('Não foi possível concluir a atualização no Jira. As consultas selecionadas sem novos dados foram omitidas.');
    logger.error(`Acesso ao Jira: ${error instanceof Error ? error.message : String(error)}`);
  }
  const report = await generateReport(directory, runWarnings);
  logger.info(`Concluído | ${completed}/${queries.length} consultas atualizadas | ${failed} falhas | ${Math.round((Date.now() - started) / 1000)} s`);
  logger.info(`Relatório: ${report}`);
  await openReport(report);
  if (failed) process.exitCode = 1;
  if (session?.browser.isConnected()) {
    try {
      await accessGitHub(session.page, settings.uiTimeout);
    } catch (error) {
      logger.warn(`Acesso ao GitHub: ${error instanceof Error ? error.message : String(error)}. O relatório Jira está disponível.`);
      process.exitCode = 1;
    }
  }
  } finally {
    await session?.browser.close().catch(error => logger.warn(`Fecho do navegador: ${error.message}`));
  }
}

main().catch((error: unknown) => {
  logger.error(`Execução interrompida: ${error instanceof Error ? error.message : 'Erro desconhecido.'}`);
  process.exitCode = 1;
});
