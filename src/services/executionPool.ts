import type { BrowserContext, Page } from 'playwright';

/** Padrão do T2D: abas reutilizadas, concorrência limitada e fecho antes de propagar erros. */
export async function collectWithPages<T>(
  context: BrowserContext, items: readonly T[], collect: (page: Page, item: T) => Promise<void>, concurrency = 2,
): Promise<void> {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 2) {
    throw new Error('A concorrência deve ser 1 ou 2.');
  }
  let next = 0;
  let failed = false;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    let page: Page | undefined;
    try {
      page = await context.newPage();
      while (!failed && next < items.length) {
        const index = next++;
        await collect(page, items[index]!);
      }
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      await page?.close();
    }
  });
  const settled = await Promise.allSettled(workers);
  const failure = settled.find(result => result.status === 'rejected');
  if (failure?.status === 'rejected') throw failure.reason;
}
