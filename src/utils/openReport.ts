import { execFile } from 'node:child_process';
import { access } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { logger } from './logger.js';

const execute = promisify(execFile);

/** Abre o HTML no browser predefinido sem manter a execução à espera do browser. */
export async function openReport(file: string): Promise<void> {
  try {
    await access(file);
    const url = pathToFileURL(file).href;
    const options = { windowsHide: true, timeout: 15_000 };
    if (process.platform === 'win32') {
      // O caminho é um dado separado, nunca código interpolado na shell.
      await execute('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        "$ErrorActionPreference = 'Stop'; Start-Process -FilePath $env:QA_REPORT_URL"],
      { ...options, env: { ...process.env, QA_REPORT_URL: url } });
    } else {
      await execute(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], options);
    }
  } catch (error) {
    logger.warn(`Não foi possível abrir o browser. Abra o relatório: ${file}`);
    logger.debug(error instanceof Error ? error.message : String(error));
  }
}
