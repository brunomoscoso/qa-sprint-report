import { mkdir, mkdtemp } from 'node:fs/promises';
import path from 'node:path';

export async function createRunDirectory(root: string): Promise<string> {
  const downloads = path.join(root, 'downloads');
  await mkdir(downloads, { recursive: true });
  return mkdtemp(path.join(downloads, `${new Date().toISOString().replace(/[:.]/g, '-')}-`));
}
