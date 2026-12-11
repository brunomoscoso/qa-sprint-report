import { logger } from '../utils/logger.js';
﻿import type { Page } from 'playwright';
import type { Settings } from '../config/environment.js';
import type { JiraQuery } from '../config/queries.js';
import { COLUMN_SELECTORS, EXPORT_SELECTORS, SEARCH_SELECTORS } from '../config/selectors.js';

export async function executeJql(page: Page, query: JiraQuery, settings: Settings): Promise<void> {
  const url = new URL(`${settings.jiraUrl}/issues/`);
  // Abre a pesquisa sem carregar a JQL por URL: a execução é feita pelo botão Search.
  url.searchParams.set('jql', '');
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: settings.uiTimeout });
  await page.locator(COLUMN_SELECTORS.trigger).waitFor({ state: 'visible', timeout: settings.uiTimeout });
  await page.locator(EXPORT_SELECTORS.trigger).waitFor({ state: 'visible', timeout: settings.uiTimeout });
  const input = page.locator(SEARCH_SELECTORS.input);
  if (!(await input.isVisible())) {
    await page.getByText('Advanced', { exact: true }).click({ timeout: settings.uiTimeout });
  }
  await input.fill(query.jql, { timeout: settings.uiTimeout });
  if ((await input.inputValue()).trim() !== query.jql.trim()) {
    throw new Error(`Não foi possível preencher a JQL de ${query.id}.`);
  }
  // Regista a tabela anterior para não exportar linhas antigas enquanto a pesquisa carrega.
  await page.evaluate(selectors => {
    const selector = `${selectors.resultLinks}, ${selectors.empty}`;
    const nodes = Array.from(document.querySelectorAll(selector));
    (window as unknown as { __qaSearchState: unknown }).__qaSearchState = {
      nodes, html: nodes.map(node => node.outerHTML).join(''),
    };
  }, SEARCH_SELECTORS);
  await page.locator(SEARCH_SELECTORS.submit).click({ timeout: settings.uiTimeout });
  try {
    await page.waitForFunction(({ selectors, jql }) => {
      const visible: Record<string, boolean> = {};
      for (const selector of [selectors.error, selectors.loading, selectors.resultLinks, selectors.empty]) {
        visible[selector] = Array.from(document.querySelectorAll(selector))
          .some(el => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0 && getComputedStyle(el).visibility !== 'hidden');
      }
      if (visible[selectors.error]) return true;
      if (new URL(location.href).searchParams.get('jql')?.trim() !== jql.trim()) return false;
      const before = (window as unknown as {
        __qaSearchState?: { nodes: Element[]; html: string };
      }).__qaSearchState;
      const nodes = Array.from(document.querySelectorAll(`${selectors.resultLinks}, ${selectors.empty}`));
      const refreshed = !before || nodes.length !== before.nodes.length ||
        nodes.some((node, index) => node !== before.nodes[index]) ||
        nodes.map(node => node.outerHTML).join('') !== before.html;
      return refreshed && !visible[selectors.loading] && (visible[selectors.resultLinks] || visible[selectors.empty]);
    }, { selectors: SEARCH_SELECTORS, jql: query.jql }, { timeout: settings.uiTimeout });
  } catch (error) {
    throw new Error(`Não foi possível detetar os resultados de ${query.id}. Verifique os seletores de resultados/carregamento em src/config/selectors.ts. ${error instanceof Error ? error.message : ''}`, { cause: error });
  }
  if (await page.locator(SEARCH_SELECTORS.error).filter({ visible: true }).count()) {
    const messages = await page.locator(SEARCH_SELECTORS.error).filter({ visible: true }).allTextContents();
    const detail = [...new Set(messages.map(message => message.replace(/\s+/g, ' ').trim()).filter(Boolean))].join('; ');
    throw new Error(`O Jira apresentou um erro na pesquisa ${query.id}: ${detail.slice(0, 600) || 'sem mensagem visível'}`);
  }
  const current = new URL(page.url());
  if (current.origin !== url.origin || current.pathname !== url.pathname ||
      current.searchParams.get('jql')?.trim() !== query.jql.trim()) {
    throw new Error(`A página não corresponde à JQL de ${query.id}.`);
  }
  logger.debug(`Pesquisa carregada: ${query.id}.`);
}
