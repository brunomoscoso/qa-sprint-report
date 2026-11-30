import { loadSettings, projectRoot } from './config/environment.js';
import { getQueries, validateQueries } from './config/queries.js';
import { createBrowserSession } from './auth/microsoftAuth.js';
import { executeJql } from './services/jiraSearch.js';
import { ensureRequiredColumns } from './services/jiraColumns.js';
import { downloadTestRuns } from './services/fileDownload.js';
import { createRunDirectory } from './utils/runDirectory.js';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { generateReport } from './reports/reportGenerator.js';
import { visitWeeklyTestExecutions } from './services/weeklyTestExecutions.js';

async function main(): Promise<void> {
  const settings = loadSettings();
  const queries = validateQueries(getQueries());
  const directory = await createRunDirectory(projectRoot);
  const { browser, page } = await createBrowserSession(settings.authIssue, settings);
  try {
    for (const query of queries) {
      console.log(`A executar pesquisa: ${query.folder}/${query.id}`);
      const queryDirectory = path.join(directory, query.folder, query.id);
      await mkdir(queryDirectory, { recursive: true });
      await writeFile(path.join(queryDirectory, 'query.json'), JSON.stringify(query, null, 2), 'utf8');
      await executeJql(page, query, settings);
      await ensureRequiredColumns(page, settings);
      const file = await downloadTestRuns(page, query.id, queryDirectory, settings);
      console.log(`Excel guardado: ${file}`);
      if (query.folder === 'weekly-test-executions-dev' || query.folder === 'weekly-test-executions-qua') {
        await visitWeeklyTestExecutions(page, file, settings, query.folder === 'weekly-test-executions-dev' ? 'dev' : 'qua');
      }
      // Ponto de extensão para processamento, sem interpretar valores ou campos.
    }
    console.log('Recolha concluída. Os ficheiros Excel originais estão preservados.');
  } finally {
    await browser.close();
  }
  console.log(`Relatório HTML gerado: ${await generateReport(directory)}`);
}

main().catch((error: unknown) => {
  console.error('Execução interrompida:', error instanceof Error ? error.message : 'Erro desconhecido.');
  process.exitCode = 1;
});
