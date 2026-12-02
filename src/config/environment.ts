import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { projectSettings } from './project.js';

export const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Configure ${name} no ficheiro .env.`);
  return value;
}

export function loadJiraUrl(): string {
  const url = new URL(required('JIRA_URL'));
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('JIRA_URL deve ser uma URL HTTPS base, sem credenciais, query ou fragmento.');
  }
  return url.href.replace(/\/+$/, '');
}

export function loadSettings() {
  const jiraUrl = loadJiraUrl();
  const { authIssue, delimiter, encoding, uiTimeout, downloadTimeout } = projectSettings;
  if (authIssue && !/^[A-Z][A-Z0-9_]*-\d+$/i.test(authIssue)) {
    throw new Error('Percurso de autenticação pendente: definir authIssue em src/config/project.ts, como no T2D.');
  }
  if (![',', ';', '\t'].includes(delimiter)) throw new Error('Separador CSV inválido em src/config/project.ts.');
  if (!Buffer.isEncoding(encoding)) throw new Error('Codificação CSV não suportada pelo Node.js.');
  if (![uiTimeout, downloadTimeout].every((value) => Number.isSafeInteger(value) && value > 0)) {
    throw new Error('Os tempos de espera em src/config/project.ts devem ser inteiros positivos.');
  }
  return {
    jiraUrl,
    email: required('JIRA_LOGIN_EMAIL'),
    authIssue,
    delimiter,
    encoding,
    uiTimeout,
    downloadTimeout,
  };
}

export type Settings = ReturnType<typeof loadSettings>;
