import assert from 'node:assert/strict';
import test from 'node:test';
import type { BrowserContext, Page } from 'playwright';
import { collectWithPages } from '../src/services/executionPool.js';

function contextFixture() {
  const pages: { close: () => Promise<void>; closed: boolean }[] = [];
  const context = { newPage: async () => {
    const page = { closed: false, close: async () => { page.closed = true; } };
    pages.push(page);
    return page;
  } } as unknown as BrowserContext;
  return { context, pages };
}

test('pool reutiliza duas abas e processa cada item uma vez', async () => {
  const { context, pages } = contextFixture();
  const processed: number[] = [];
  const used = new Set<Page>();
  await collectWithPages(context, [1, 2, 3, 4, 5], async (page, item) => {
    used.add(page);
    processed.push(item);
  });
  assert.equal(pages.length, 2);
  assert.equal(used.size, 2);
  assert.deepEqual(processed.sort(), [1, 2, 3, 4, 5]);
  assert.ok(pages.every(page => page.closed));
});

test('pool para novos itens numa falha e aguarda as abas em curso antes de rejeitar', async () => {
  const { context, pages } = contextFixture();
  const processed: number[] = [];
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const run = collectWithPages(context, [1, 2, 3, 4], async (_, item) => {
    processed.push(item);
    if (item === 1) throw new Error('falha de extração');
    await pending;
  });
  // Deixa a primeira aba falhar enquanto a segunda ainda está a extrair.
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(pages.filter(page => page.closed).length, 1);
  release();
  await assert.rejects(run, /falha de extração/);
  assert.deepEqual(processed, [1, 2]);
  assert.ok(pages.every(page => page.closed));
});

test('pool aceita modo sequencial e não abre abas sem itens', async () => {
  const { context, pages } = contextFixture();
  await collectWithPages(context, [], async () => {});
  assert.equal(pages.length, 0);
  await collectWithPages(context, [1, 2], async () => {}, 1);
  assert.equal(pages.length, 1);
  await assert.rejects(collectWithPages(context, [1], async () => {}, 3), /concorrência/);
});
