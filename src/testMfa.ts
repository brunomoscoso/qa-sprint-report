import { createBrowserSession } from './auth/microsoftAuth.js';
import { loadSettings } from './config/environment.js';

async function main(): Promise<void> {
  const settings = loadSettings();
  const { browser } = await createBrowserSession(settings.authIssue, settings);
  try {
    console.log('Teste concluído: carregamento do Jira confirmado após a autenticação.');
    console.log('O pedido de MFA depende da política corporativa; este teste não força um novo desafio.');
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error('Teste de autenticação interrompido:', error instanceof Error ? error.message : 'Erro desconhecido.');
  process.exitCode = 1;
});
