import { logger } from '../utils/logger.js';
import { errors, type Page } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Settings } from '../config/environment.js';
import { STORY_SELECTORS } from '../config/selectors.js';
import { projectSettings } from '../config/project.js';
import { collectWithPages } from './executionPool.js';
import { readExcelExports, type IssueRecord } from '../processors/excelProcessor.js';

export type WeeklyEnvironment = 'dev' | 'qua';

export interface WeeklyStoryVisit {
  key: string;
  url: string;
  executions: { key: string; url: string }[];
  status: 'pending' | 'opened' | 'failed';
  fieldsStatus: 'pending' | 'extracted' | 'not-story' | 'missing-points';
  storyPoints: number | null;
  error: string | null;
}

export function weeklyLinkedKeys(rows: readonly IssueRecord[]): Map<string, string[]> {
  const links = new Map<string, string[]>();
  for (const row of rows) {
    for (const key of (row.fields.Links ?? '').match(/\b[A-Z][A-Z0-9_]*-\d+\b/gi) ?? []) {
      const normalized = key.toUpperCase();
      const executions = links.get(normalized) ?? [];
      if (!executions.includes(row.key)) executions.push(row.key);
      links.set(normalized, executions);
    }
  }
  return links;
}

/** Visita os Links exportados, preservando a associação à TE de cada linha. */
export async function visitWeeklyTestExecutions(
  searchPage: Page, file: string, settings: Settings, environment: WeeklyEnvironment,
): Promise<void> {
  if (path.extname(file).toLowerCase() !== '.xlsx') {
    throw new Error(`A leitura das Keys ${environment.toUpperCase()} requer uma exportação .xlsx.`);
  }
  const [data] = await readExcelExports(file);
  if (!data || data.query.folder !== `weekly-test-executions-${environment}`) {
    throw new Error(`O ficheiro não corresponde à query de Test Executions ${environment.toUpperCase()}.`);
  }
  if (!data.headers.includes('Links')) throw new Error(`Coluna Links ausente na exportação ${environment.toUpperCase()}.`);
  const links = weeklyLinkedKeys(data.rows);
  const withoutLinks = data.issues.filter(row => !weeklyLinkedKeys([row]).size).length;
  if (withoutLinks) logger.warn(`${data.query.project} | ${environment.toUpperCase()} | ${withoutLinks} de ${data.issues.length} execuções sem links de issues reconhecidos; não foi possível procurar as stories associadas.`);
  await visitWeeklyExecutionKeys(searchPage, [...links.keys()], path.dirname(file), settings, links, environment);
}

export async function visitWeeklyExecutionKeys(
  searchPage: Page, keys: readonly string[], directory: string, settings: Settings,
  executions: ReadonlyMap<string, string[]> = new Map(),
  environment: WeeklyEnvironment = 'dev',
): Promise<void> {
  const uniqueKeys = [...new Set(keys)];
  if (uniqueKeys.some(key => !/^[A-Z][A-Z0-9_]*-\d+$/i.test(key))) {
    throw new Error(`Key inválida na exportação ${environment.toUpperCase()}.`);
  }
  const visits: WeeklyStoryVisit[] = uniqueKeys.map(key => ({
    key, url: `${settings.jiraUrl}/browse/${encodeURIComponent(key)}`,
    executions: (executions.get(key) ?? []).map(te => ({ key: te, url: `${settings.jiraUrl}/browse/${encodeURIComponent(te)}` })),
    status: 'pending', fieldsStatus: 'pending', storyPoints: null, error: null,
  }));
  await mkdir(directory, { recursive: true });
  const manifest = path.join(directory, `${environment}-test-executions.json`);
  // Serializa as escritas: as duas abas não podem sobrescrever o JSON em simultâneo.
  let writes = Promise.resolve();
  const save = () => {
    const snapshot = JSON.stringify(visits, null, 2);
    writes = writes.then(() => writeFile(manifest, snapshot, 'utf8'));
    return writes;
  };
  await save();
  if (!visits.length) {
    logger.info(`${environment.toUpperCase()}: a exportação não contém Keys para visitar.`);
    return;
  }
  try {
    await collectWithPages(searchPage.context(), visits, async (page, visit) => {
      logger.debug(`${environment.toUpperCase()}: a abrir ${visit.key}`);
      try {
        const response = await page.goto(visit.url, { waitUntil: 'domcontentloaded', timeout: settings.uiTimeout });
        if (response && !response.ok()) throw new Error(`HTTP ${response.status()}`);
        await page.waitForURL(url => {
          const expected = new URL(visit.url);
          return url.origin === expected.origin && url.pathname === expected.pathname;
        }, { timeout: settings.uiTimeout });
        const type = page.locator(STORY_SELECTORS.type);
        await type.waitFor({ state: 'visible', timeout: settings.uiTimeout });
        if ((await type.innerText()).trim().toLowerCase() !== 'story') {
          visit.fieldsStatus = 'not-story';
        } else {
          const points = page.locator(STORY_SELECTORS.storyPoints);
          let raw = '';
          try {
            // Aguarda também campos carregados depois do tipo da issue.
            await points.waitFor({ state: 'visible', timeout: settings.uiTimeout });
            raw = (await points.innerText()).trim();
          } catch (error) {
            // Uma Story confirmada pode não apresentar o campo na sua configuração.
            // Falhas de navegação/página e outros erros continuam a ser falhas de recolha.
            if (!(error instanceof errors.TimeoutError) || page.url() !== visit.url ||
              !await type.isVisible() || (await type.innerText()).trim().toLowerCase() !== 'story' ||
              await points.isVisible()) throw error;
          }
          if (/^\d+(?:[.,]\d+)?$/.test(raw)) {
            visit.storyPoints = Number(raw.replace(',', '.'));
            if (!Number.isFinite(visit.storyPoints)) throw new Error('Story Points inválidos.');
            visit.fieldsStatus = 'extracted';
          } else if (['', 'none', 'nenhum', '—', '-'].includes(raw.toLowerCase())) {
            visit.fieldsStatus = 'missing-points';
          } else {
            throw new Error(`Story Points inválidos: ${raw}`);
          }
        }
        visit.status = 'opened';
        await save();
      } catch (error) {
        visit.status = 'failed';
        visit.error = error instanceof Error ? error.message : 'Erro desconhecido';
        await save();
        throw new Error(`Não foi possível processar o link ${environment.toUpperCase()} ${visit.key} (${visit.url}): ${visit.error}`, { cause: error });
      }
  }, projectSettings.extractionConcurrency);
  } finally {
    const missing = visits.filter(visit => visit.fieldsStatus === 'missing-points').length;
    const failed = visits.filter(visit => visit.status === 'failed').length;
    const pending = visits.filter(visit => visit.status === 'pending').length;
    const summary = `${environment.toUpperCase()}: ${visits.filter(visit => visit.status === 'opened').length}/${visits.length} links verificados; ${visits.filter(visit => visit.fieldsStatus === 'extracted').length} stories com pontos extraídos`;
    if (missing || failed || pending) logger.warn(`${summary}; ${missing} sem Story Points, ${failed} falhas, ${pending} por visitar.`);
    else logger.info(`${summary}.`);
  }
}
