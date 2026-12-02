import { mkdir, mkdtemp, rename, rm, lstat, writeFile, readdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import type { JiraQuery } from '../config/queries.js';

export interface QueryStatus {
  project: string;
  folder: string;
  id: string;
  status: 'complete' | 'partial' | 'failed';
  attemptedAt: string;
  error?: string;
  previousData: boolean;
  attempts?: number;
}

interface RetryOptions {
  maxAttempts?: number;
  delayMs?: number;
  onRetry?: (nextAttempt: number, maxAttempts: number, error: string) => void;
}

/** A tentativa fica fora de current; só substitui os dados após validar o Excel. */
export async function runQueryAttempt(directory: string, query: JiraQuery,
  collect: (staging: string, dataReady: () => void) => Promise<void>,
  options: RetryOptions = {}): Promise<QueryStatus> {
  const maxAttempts = options.maxAttempts ?? 1;
  const delayMs = options.delayMs ?? 2000;
  if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || !Number.isFinite(delayMs) || delayMs < 0) {
    throw new Error('Configuração de tentativas inválida.');
  }
  if (![query.folder, query.id].every(value => /^[a-z0-9][a-z0-9_-]*$/i.test(value))) throw new Error('Destino de consulta inválido.');
  const root = path.resolve(directory);
  const parent = path.join(root, query.folder);
  const target = path.join(parent, query.id);
  for (const candidate of [root, parent, target]) {
    const info = await lstat(candidate).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (info?.isSymbolicLink()) throw new Error(`Destino não pode ser um link: ${candidate}`);
  }
  const staging = await mkdtemp(path.join(path.dirname(root), '.query-'));
  const backup = path.join(staging, 'previous');
  let incoming: string | undefined;
  let attempts = 0;
  let backupNeedsRecovery = false;
  let failure: string | undefined;
  const previous = await lstat(target).then(() => true, (error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return false;
    throw error;
  });
  try {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      attempts = attempt;
      const attemptDirectory = path.join(staging, `attempt-${attempt}`);
      await mkdir(attemptDirectory);
      await writeFile(path.join(attemptDirectory, 'query.json'), JSON.stringify(query, null, 2), 'utf8');
      let ready = false;
      failure = undefined;
      try { await collect(attemptDirectory, () => { ready = true; }); }
      catch (error) { failure = error instanceof Error ? error.message : String(error); }
      if (ready) incoming = attemptDirectory;
      if (!ready && !failure) failure = 'A consulta não produziu um Excel válido.';
      if (!failure) break;
      if (attempt < maxAttempts) {
        options.onRetry?.(attempt + 1, maxAttempts, failure);
        await delay(delayMs * attempt);
      }
    }
    const previousData = previous && (await readdir(target)).some(file => /\.xlsx$/i.test(file));
    const status: QueryStatus = { project: query.project, folder: query.folder, id: query.id,
      status: failure ? incoming ? 'partial' : 'failed' : 'complete', attempts,
      attemptedAt: new Date().toISOString(), error: failure, previousData: !incoming && previousData };
    await mkdir(parent, { recursive: true });
    if (incoming) {
      await writeFile(path.join(incoming, 'status.json'), JSON.stringify(status, null, 2), 'utf8');
      if (previous) { await rename(target, backup); backupNeedsRecovery = true; }
      try { await rename(incoming, target); backupNeedsRecovery = false; }
      catch (error) {
        if (previous) { await rename(backup, target); backupNeedsRecovery = false; }
        throw error;
      }
    } else {
      await mkdir(target, { recursive: true });
      await writeFile(path.join(target, 'status.json'), JSON.stringify(status, null, 2), 'utf8');
    }
    return status;
  } finally {
    // mkdtemp cria este destino diretamente na pasta downloads, fora de current.
    if (path.dirname(staging) !== path.dirname(root) || !path.basename(staging).startsWith('.query-')) throw new Error('Destino temporário inválido.');
    if (!backupNeedsRecovery) await rm(staging, { recursive: true, force: true });
  }
}
