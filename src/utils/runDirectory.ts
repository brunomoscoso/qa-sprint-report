import { mkdir, lstat, rm } from 'node:fs/promises';
import path from 'node:path';

export async function createRunDirectory(root: string, preserve = false): Promise<string> {
  const project = path.resolve(root);
  const targets = ['downloads', 'output'].map(folder => path.join(project, folder, 'current'));
  // Verifica todos os destinos antes de apagar; não atravessa junctions/symlinks.
  for (const target of targets) {
    if (!target.startsWith(project + path.sep)) throw new Error('Destino fora do projeto.');
    for (const candidate of [path.dirname(target), target]) {
      const info = await lstat(candidate).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return null;
        throw error;
      });
      if (info?.isSymbolicLink()) throw new Error(`Destino não pode ser um link: ${candidate}`);
    }
  }
  for (const target of targets) {
    if (!preserve) await rm(target, { recursive: true, force: true });
    await mkdir(target, { recursive: true });
  }
  return targets[0]!;
}
