/** Configuração técnica. O .env contém apenas URL e e-mail. */
export const projectSettings = {
  githubOrganizationUrl: 'https://github.com/galpenergia',
  // Vazio abre diretamente /issues/?jql=; uma chave permite login por issue.
  authIssue: '',
  delimiter: ',',
  encoding: 'utf8' as BufferEncoding,
  uiTimeout: 60_000,
  downloadTimeout: 180_000,
  // Como no T2D: 1 ou 2 abas reutilizadas para extrair as Stories.
  extractionConcurrency: 2,
};
