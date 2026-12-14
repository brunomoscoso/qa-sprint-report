import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';
import { renderReport } from '../src/reports/reportGenerator.js';

test('nova extração atualiza os dados e restaura textos, linhas removidas e título personalizado', async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    let html = await renderReport([], 'first', '.', [], [], new Date('2026-12-14T12:00:00Z'));
    await page.route('http://qa.test/**', route => route.fulfill({ contentType: 'text/html', body: html }));
    await page.goto('http://qa.test/report.html');
    await page.locator('.weekly-notes').fill('Notas\nSegunda linha <script>texto</script>');
    const highlights = page.locator('[data-executive-group="highlights"]');
    const attention = page.locator('[data-executive-group="attention"]');
    await highlights.getByRole('textbox').fill('Destaque mantido');
    await highlights.locator('[data-add-executive]').click();
    await highlights.getByRole('textbox').last().fill('Outro destaque');
    await attention.locator('[data-remove-executive]').click();
    await page.getByRole('textbox', { name: 'Risco', exact: true }).fill('Dependência');
    await page.getByRole('textbox', { name: 'Mitigação', exact: true }).fill('Acompanhar');
    const oldTitle = await page.locator('.weekly-title').innerText();
    html = (await renderReport([], 'second', '.', [], [], new Date('2026-12-21T12:00:00Z')))
      .replace('Sem dados disponíveis nesta extração.', 'Dados da nova extração');
    await page.reload();
    assert.ok((await page.content()).includes('Dados da nova extração'));
    assert.notEqual(await page.locator('.weekly-title').innerText(), oldTitle);
    assert.equal(await page.locator('.weekly-notes').innerText(), 'Notas\nSegunda linha <script>texto</script>');
    assert.deepEqual(await highlights.getByRole('textbox').allInnerTexts(), ['Destaque mantido', 'Outro destaque']);
    assert.equal(await attention.getByRole('textbox').count(), 0);
    assert.equal(await page.getByRole('textbox', { name: 'Risco', exact: true }).innerText(), 'Dependência');
    assert.equal(await page.getByRole('textbox', { name: 'Mitigação', exact: true }).innerText(), 'Acompanhar');
    await page.locator('.weekly-title').fill('Título manual');
    await page.locator('[data-remove-risk]').click();
    await page.reload();
    assert.equal(await page.locator('.weekly-title').innerText(), 'Título manual');
    assert.equal(await page.locator('[data-risk-items] tr').count(), 0);
    await page.locator('[data-add-risk]').click();
    await page.getByRole('textbox', { name: 'Risco', exact: true }).fill('Novo risco');
    await page.reload();
    assert.equal(await page.getByRole('textbox', { name: 'Risco', exact: true }).innerText(), 'Novo risco');
    // O snapshot guardado deve manter o próprio conteúdo mesmo no endereço original.
    const copy = await page.evaluate(() => {
      const root = document.documentElement.cloneNode(true) as HTMLElement;
      root.dataset.savedCopy = 'true';
      return root.outerHTML;
    });
    await highlights.getByRole('textbox').first().fill('Edição posterior');
    html = copy;
    await page.reload();
    assert.equal(await highlights.getByRole('textbox').first().innerText(), 'Destaque mantido');
  } finally { await browser.close(); }
});

test('armazenamento inválido ou bloqueado não impede editar, adicionar e guardar HTML', async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    for (const blocked of [false, true]) {
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      const html = await renderReport([], 'test', '.');
      await page.route('http://qa.test/**', route => route.fulfill({ contentType: 'text/html', body: html }));
      await page.addInitScript(block => {
        if (block) Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        else localStorage.setItem('qa-sprint-report:notes:v1:' + location.pathname, '{broken');
      }, blocked);
      await page.goto('http://qa.test/report.html');
      await page.locator('.weekly-notes').fill('Texto disponível');
      await page.locator('[data-add-risk]').click();
      assert.equal(await page.locator('[data-risk-items] tr').count(), 2);
      if (blocked) assert.match(await page.locator('#action-status').innerText(), /Use Guardar HTML/);
      const download = page.waitForEvent('download');
      await page.locator('#save').click();
      assert.equal((await download).suggestedFilename(), 'qa-sprint-follow-up.html');
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
});
