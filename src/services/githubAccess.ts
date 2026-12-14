import type { Page } from 'playwright';
import { projectSettings } from '../config/project.js';
import { logger } from '../utils/logger.js';

/** Etapa de acesso; os campos da extração GitHub ainda estão por definir. */
export async function accessGitHub(page: Page, timeout: number): Promise<void> {
  logger.info('GitHub | A abrir a organização após a recolha do Jira.');
  const response = await page.goto(projectSettings.githubOrganizationUrl, {
    waitUntil: 'domcontentloaded', timeout,
  });
  if (response && response.status() >= 400) {
    throw new Error(`GitHub devolveu HTTP ${response.status()}.`);
  }
  logger.info('GitHub | Conclua a autenticação, se necessário. A extração automática ainda não está configurada. Feche esta aba para terminar; o relatório Jira já foi gerado.');
  if (!page.isClosed()) await page.waitForEvent('close', { timeout: 0 });
}
