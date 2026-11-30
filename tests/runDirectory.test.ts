import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, writeFile, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRunDirectory } from '../src/utils/runDirectory.js';

test('nova execução reutiliza current e remove resultados anteriores sem tocar noutros ficheiros', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'qa-run-'));
  const first = await createRunDirectory(root);
  await mkdir(path.join(first, 'old-query'));
  await writeFile(path.join(first, 'old-query', 'old.xlsx'), 'old');
  await writeFile(path.join(root, 'output', 'current', 'report.html'), 'old');
  await writeFile(path.join(root, 'downloads', '.gitkeep'), '');
  await writeFile(path.join(root, 'source.txt'), 'preserve');
  assert.equal(await createRunDirectory(root), first);
  assert.deepEqual(await readdir(first), []);
  assert.deepEqual(await readdir(path.join(root, 'output', 'current')), []);
  assert.equal(await readFile(path.join(root, 'source.txt'), 'utf8'), 'preserve');
  assert.equal(await readFile(path.join(root, 'downloads', '.gitkeep'), 'utf8'), '');
});
