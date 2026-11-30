import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadSettings, projectRoot } from './config/environment.js';
import { COLUMN_SELECTORS } from './config/selectors.js';
import { ensureRequiredColumns, searchDefaultColumn } from './services/jiraColumns.js';
import { downloadTestRuns } from './services/fileDownload.js';
import { createRunDirectory } from './utils/runDirectory.js';

async function main(): Promise<void> {
  const settings = loadSettings();
  const browser = await chromium.launch({ channel: 'msedge', headless: false });
  try {
    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();
    await page.goto(`${settings.jiraUrl}/issues/?jql=`, { waitUntil: 'domcontentloaded' });
    console.log('Conclua o login e o MFA no Edge. A aguardar o botão Columns na pesquisa...');
    const columns = page.locator(COLUMN_SELECTORS.trigger);
    await columns.waitFor({ state: 'visible', timeout: 10 * 60 * 1000 });
    if (new URL(page.url()).origin !== new URL(settings.jiraUrl).origin) {
      throw new Error('A página atual não pertence ao Jira configurado.');
    }
    const buttonHtml = await columns.evaluate(element => element.outerHTML);
    const exportFile = process.argv.includes('--download');
    const configure = process.argv.includes('--configure') || exportFile;
    if (configure) await ensureRequiredColumns(page, settings);
    await searchDefaultColumn(page, '', settings);
    const menu = await page.locator(COLUMN_SELECTORS.dialog).evaluate(el => {
      return [{
        html: el.outerHTML,
        controls: Array.from(el.querySelectorAll('input, button, [role="checkbox"], [role="option"], label'))
          .map(control => ({
            tag: control.tagName,
            id: control.id,
            name: control.getAttribute('name'),
            role: control.getAttribute('role'),
            text: control.textContent?.trim(),
            checked: control instanceof HTMLInputElement ? control.checked : control.getAttribute('aria-checked'),
          })),
      }];
    });
    if (!menu.length) throw new Error('O menu não foi identificado após abrir Columns.');
    const directory = join(projectRoot, 'output', 'inspection');
    await mkdir(directory, { recursive: true });
    const file = join(directory, 'columns.json');
    await writeFile(file, JSON.stringify({ buttonHtml, menu }, null, 2), 'utf8');
    console.log(`Seletores e estados recolhidos em ${file}`);
    if (exportFile) {
      const dialog = page.locator(COLUMN_SELECTORS.dialog);
      await dialog.locator(COLUMN_SELECTORS.cancel).click({ timeout: settings.uiTimeout });
      await dialog.waitFor({ state: 'hidden', timeout: settings.uiTimeout });
      const downloads = await createRunDirectory(projectRoot);
      const exported = await downloadTestRuns(page, 'teste-pesquisa', downloads, settings);
      console.log(`Excel guardado: ${exported}`);
    }
    console.log(configure
      ? 'Colunas base aplicadas em My Defaults. Pode fechar o Edge quando terminar.'
      : 'Nenhuma coluna foi alterada. Pode fechar o Edge quando terminar.');
    await new Promise<void>(resolve => browser.once('disconnected', () => resolve()));
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error('Inspeção interrompida:', error instanceof Error ? error.message : 'Erro desconhecido.');
  process.exitCode = 1;
});
