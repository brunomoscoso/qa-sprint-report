// Adaptado de T2D Report: src/services/browser.service.ts. Fluxo de login preservado.
import { Browser, Page, chromium } from 'playwright';

import type { Settings } from '../config/environment.js';
import { COLUMN_SELECTORS, EXPORT_SELECTORS, SELECTORS } from '../config/selectors.js';

type BrowserSession = {
  browser: Browser;
  page: Page;
};

/* =========================================================
    LOGIN MICROSOFT
    ========================================================= */

async function fillMicrosoftEmail(page: Page, JIRA_LOGIN_EMAIL: string): Promise<void> {
  console.log('\nProcurando tela de login...');

  /*
   * O campo padrão da Microsoft normalmente é:
   *
   * name="loginfmt"
   *
   * Mantemos também alguns fallbacks.
   */

  const emailInput = page
    .locator(
      ['input[name="loginfmt"]', 'input[type="email"]', 'input[autocomplete="username"]'].join(','),
    )
    .first();

  const emailVisible = await emailInput
    .waitFor({
      state: 'visible',
      timeout: 30000,
    })
    .then(() => true)
    .catch(() => false);

  if (!emailVisible) {
    console.log('ℹ️ Campo de e-mail não encontrado.');

    console.log('O Jira pode já estar autenticado ou a página de login pode ser diferente.');

    return;
  }

  /*
   * Preenche o e-mail.
   */

  await emailInput.fill(JIRA_LOGIN_EMAIL);

  console.log(`✅ E-mail preenchido: ${JIRA_LOGIN_EMAIL}`);

  /*
   * Botão padrão da Microsoft:
   *
   * id="idSIButton9"
   *
   * Geralmente representa:
   *
   * Next
   * Avançar
   * Entrar
   */

  const submitButton = page
    .locator(['#idSIButton9', 'input[type="submit"]', 'button[type="submit"]'].join(','))
    .first();

  const buttonVisible = await submitButton.isVisible().catch(() => false);

  if (!buttonVisible) {
    console.log('⚠️ Botão para continuar não encontrado.');

    return;
  }

  await submitButton.click();

  console.log('✅ Login iniciado.');
}

/* =========================================================
    CRIA SESSÃO
    ========================================================= */

export async function createBrowserSession(firstPrit: string, settings: Settings): Promise<BrowserSession> {
  const JIRA_URL = settings.jiraUrl;
  const browser = await chromium.launch({
    channel: 'msedge',

    headless: false,
  });

  try {
  const context = await browser.newContext({ acceptDownloads: true });

  let contextClosed = false;
  context.once('close', () => {
    contextClosed = true;
  });

  const page = await context.newPage();

  console.log('\nAbrindo Jira...');

  const loginUrl = firstPrit ? `${JIRA_URL}/browse/${firstPrit}` : `${JIRA_URL}/issues/?jql=`;
  await page.goto(loginUrl, {
    waitUntil: 'domcontentloaded',
  });

  /*
   * Espera possíveis redirects:
   *
   * Jira
   * ↓
   * Microsoft Login
   */

  await page.waitForTimeout(2000);

  /*
   * Preenche automaticamente
   * e-mail e inicia o login.
   */

  await fillMicrosoftEmail(page, settings.email);

  console.log('\n');

  console.log('Conclua agora a autenticação corporativa / MFA / Authenticator.');

  console.log('Aguardando o Jira carregar...');

  try {
    const issueUrl = new URL(loginUrl);
    await page.waitForURL(
      (url) => url.origin === issueUrl.origin && url.pathname === issueUrl.pathname,
      { waitUntil: 'domcontentloaded', timeout: 10 * 60 * 1000 },
    );
    if (firstPrit) {
      await page.locator(SELECTORS.title).waitFor({ state: 'visible', timeout: 90000 });
    } else {
      await page.locator(COLUMN_SELECTORS.trigger).waitFor({ state: 'visible', timeout: 10 * 60 * 1000 });
      await page.locator(EXPORT_SELECTORS.trigger).waitFor({ state: 'visible', timeout: settings.uiTimeout });
    }
  } catch (error) {
    await browser.close();
    throw new Error(
      'Não foi possível confirmar o carregamento do Jira após o login. Conclua a autenticação e verifique o acesso à página configurada.',
      { cause: error },
    );
  }

  console.log('✅ Carregamento do Jira confirmado.');

  if (!browser.isConnected() || contextClosed) {
    throw new Error(
      'O navegador ou o contexto autenticado foi fechado. Não é possível iniciar a extração.',
    );
  }

  let extractionPage: Page;
  try {
    extractionPage = await context.newPage();
  } catch (error) {
    throw new Error(
      'Não foi possível abrir a página de extração no contexto autenticado. Verifique se o navegador e o contexto continuam abertos.',
      { cause: error },
    );
  }

  return {
    browser,
    page: extractionPage,
  };
  } catch (error) {
    await browser.close();
    throw error;
  }
}
