import { logger } from '../utils/logger.js';
import type { Page } from 'playwright';
import type { Settings } from '../config/environment.js';
import { COLUMN_SELECTORS } from '../config/selectors.js';
import { requiredColumns } from '../config/columns.js';

/** Pode ser chamada novamente para cada query, mesmo com o menu aberto. */
export async function openMyDefaultColumns(page: Page, settings: Pick<Settings, 'uiTimeout'>): Promise<void> {
  const timeout = settings.uiTimeout;
  const dialog = page.locator(COLUMN_SELECTORS.dialog);
  if (!(await dialog.isVisible())) {
    await page.locator(COLUMN_SELECTORS.trigger).click({ timeout });
  }
  await dialog.waitFor({ state: 'visible', timeout });
  const myDefaults = dialog.locator(COLUMN_SELECTORS.myDefaults);
  await myDefaults.waitFor({ state: 'visible', timeout });
  const active = await myDefaults.evaluate(element => element.classList.contains('active'));
  if (!active) await myDefaults.click({ timeout });
  await dialog.locator(COLUMN_SELECTORS.searchInput).waitFor({ state: 'visible', timeout });
}

/** Substitui a pesquisa anterior; ainda não seleciona nem aplica colunas. */
export async function searchDefaultColumn(
  page: Page,
  columnName: string,
  settings: Pick<Settings, 'uiTimeout'>,
): Promise<void> {
  await openMyDefaultColumns(page, settings);
  const input = page.locator(COLUMN_SELECTORS.dialog).locator(COLUMN_SELECTORS.searchInput);
  await input.fill(columnName, { timeout: settings.uiTimeout });
  await input.focus({ timeout: settings.uiTimeout });
}

/** Garante a presença das colunas base, preservando as outras e a ordem atual. */
export async function ensureRequiredColumns(page: Page, settings: Pick<Settings, 'uiTimeout'>): Promise<void> {
  const dialog = page.locator(COLUMN_SELECTORS.dialog);
  const timeout = settings.uiTimeout;
  await openMyDefaultColumns(page, settings);
  try {
    // Valida todos os identificadores antes de alterar a seleção.
    const available = await dialog.locator(COLUMN_SELECTORS.selectedOptions).evaluate(el =>
      Array.from((el as HTMLSelectElement).options, option => option.value),
    );
    const missing = requiredColumns.filter(column => !available.includes(column.value));
    if (missing.length) throw new Error(`Colunas indisponíveis: ${missing.map(column => column.name).join(', ')}.`);

    const selected = await dialog.locator(COLUMN_SELECTORS.selectedOptions).evaluate(el =>
      Array.from((el as HTMLSelectElement).selectedOptions, option => option.value),
    );
    const toSelect = requiredColumns.filter(column => !selected.includes(column.value));
    if (!toSelect.length) {
      await dialog.locator(COLUMN_SELECTORS.cancel).click({ timeout });
      await dialog.waitFor({ state: 'hidden', timeout });
      logger.debug('As 15 colunas base já estão selecionadas em My Defaults.');
      return;
    }

    for (const column of toSelect) {
      await searchDefaultColumn(page, column.search, settings);
      const checkboxSelector = `input[type="checkbox"][value="${column.value}"]`;
      const label = dialog.locator(COLUMN_SELECTORS.suggestions)
        .locator(COLUMN_SELECTORS.itemLabel)
        .filter({ has: page.locator(checkboxSelector) });
      const checkbox = label.locator(checkboxSelector);
      try {
        await label.waitFor({ state: 'visible', timeout });
        const wasChecked = await checkbox.isChecked();
        if (!wasChecked) await label.click({ timeout });
        // O Jira pode recriar a lista após o clique; consulta o estado atual.
        await page.waitForFunction(({ value, select }) => {
          const options = document.querySelector<HTMLSelectElement>(select)?.selectedOptions;
          return options && Array.from(options).some(option => option.value === value);
        }, {
          value: column.value,
          select: COLUMN_SELECTORS.selectedOptions,
        }, { timeout });
        logger.debug(`${column.name}: ${wasChecked ? 'já selecionada' : 'selecionada agora'}.`);
      } catch (error) {
        throw new Error(`Não foi possível selecionar a coluna ${column.name} (${column.search}).`, { cause: error });
      }
    }
    await searchDefaultColumn(page, '', settings);
    await assertRequiredColumnsSelected(page);
    // O nome acessível cobre input e button; ignora controlos de separadores ocultos.
    const done = dialog.getByRole('button', { name: 'Done', exact: true });
    const applyTimeout = Math.min(timeout, 15_000);
    try {
      await done.click({ timeout: applyTimeout });
    } catch (error) {
      throw new Error(`Não foi possível clicar em Done em ${applyTimeout / 1000}s: botão ausente, desativado ou bloqueado.`, { cause: error });
    }
    try {
      await dialog.waitFor({ state: 'hidden', timeout: applyTimeout });
    } catch (error) {
      throw new Error(`Done foi clicado, mas o menu de colunas não fechou em ${applyTimeout / 1000}s.`, { cause: error });
    }
    // Reabre para verificar o estado apresentado pelo Jira após aplicar.
    await openMyDefaultColumns(page, settings);
    await assertRequiredColumnsSelected(page);
    await dialog.locator(COLUMN_SELECTORS.cancel).click({ timeout });
    await dialog.waitFor({ state: 'hidden', timeout });
    logger.debug('As 15 colunas base estão selecionadas em My Defaults.');
  } catch (error) {
    if (await dialog.isVisible()) {
      await dialog.locator(COLUMN_SELECTORS.cancel).click({ timeout: Math.min(timeout, 2_000) }).catch(() => {});
    }
    throw error;
  }
}

async function assertRequiredColumnsSelected(page: Page): Promise<void> {
  const selected = await page.locator(COLUMN_SELECTORS.selectedOptions).evaluate(el =>
    Array.from((el as HTMLSelectElement).selectedOptions, option => option.value),
  );
  const missing = requiredColumns.filter(column => !selected.includes(column.value));
  if (missing.length) throw new Error(`Colunas não confirmadas: ${missing.map(column => column.name).join(', ')}.`);
}
