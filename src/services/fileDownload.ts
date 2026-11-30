import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { Page } from 'playwright';
import type { Settings } from '../config/environment.js';
import { EXPORT_SELECTORS } from '../config/selectors.js';

export async function downloadTestRuns(page: Page, queryId: string, directory: string, settings: Settings): Promise<string> {
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(queryId)) throw new Error('Identificador de ficheiro inválido.');
  await mkdir(directory, { recursive: true });
  const trigger = page.locator(EXPORT_SELECTORS.trigger);
  if (await trigger.getAttribute('aria-expanded') !== 'true') {
    await trigger.click({ timeout: settings.uiTimeout });
  }
  const exportLink = page.getByRole('link', { name: EXPORT_SELECTORS.testRunsName, exact: true })
    .and(page.locator(EXPORT_SELECTORS.testRunsLink));
  await exportLink.waitFor({ state: 'visible', timeout: settings.uiTimeout });
  // Aguardar o evento antes do clique. saveAs termina antes de fechar o contexto.
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: settings.downloadTimeout }),
    exportLink.click({ timeout: settings.uiTimeout }),
  ]);
  const failure = await download.failure();
  if (failure) throw new Error(`Falha no download de ${queryId}: ${failure}`);
  const extension = path.extname(download.suggestedFilename()).toLowerCase();
  if (!['.xlsx', '.xls'].includes(extension)) {
    throw new Error(`A exportação XRay não devolveu um ficheiro Excel (.xlsx ou .xls); extensão recebida: ${extension || '(nenhuma)'}.`);
  }
  const destination = path.join(directory, `${queryId}${extension}`);
  await download.saveAs(destination);
  if ((await stat(destination)).size === 0) throw new Error(`O ficheiro de ${queryId} está vazio.`);
  return destination;
}
