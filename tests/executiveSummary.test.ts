import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';
import { renderReport } from '../src/reports/reportGenerator.js';

test('resumo permite adicionar, remover, guardar e copiar os itens editados', async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(await renderReport([], 'test', '.'));
    const highlights = page.locator('[data-executive-group="highlights"]');
    const attention = page.locator('[data-executive-group="attention"]');
    await highlights.getByRole('textbox').fill('Fechamento da sprint');
    await highlights.getByRole('button', { name: 'Adicionar destaque' }).click();
    await highlights.getByRole('textbox').last().fill('121 GTRs');
    assert.equal(await page.locator('.executive-icon, [data-icon]').count(), 0);
    assert.equal(await page.locator('.risks-summary h2').innerText(), 'Riscos e Mitigações');
    await highlights.getByRole('button', { name: 'Remover' }).first().click();
    await attention.getByRole('textbox').fill('Cobertura de testes pendente');
    const risks = page.locator('.risks-summary');
    await risks.getByRole('textbox', { name: 'Risco', exact: true }).fill('Dependência de equipas');
    await risks.getByRole('textbox', { name: 'Mitigação', exact: true }).fill('Daily dedicada');
    await risks.getByRole('button', { name: 'Adicionar risco' }).click();
    await risks.getByRole('button', { name: 'Remover' }).last().click();
    const saved = await page.content();
    await page.goto('about:blank');
    await page.setContent(saved);
    assert.equal(await highlights.getByRole('textbox').innerText(), '121 GTRs');
    assert.equal(await attention.getByRole('textbox').innerText(), 'Cobertura de testes pendente');
    assert.equal(await risks.getByRole('textbox', { name: 'Risco', exact: true }).innerText(), 'Dependência de equipas');
    assert.equal(await risks.getByRole('textbox', { name: 'Mitigação', exact: true }).innerText(), 'Daily dedicada');
    const copied = await page.evaluate(() => (window as unknown as {
      createEmailClipboardHtml: (source: HTMLElement) => string;
    }).createEmailClipboardHtml(document.querySelector('.executive-summary')!));
    assert.ok(copied.includes('121 GTRs'));
    assert.ok(copied.includes('Cobertura de testes pendente'));
    assert.ok(!copied.includes('Adicionar destaque'));
    assert.ok(!copied.includes('Remover'));
    await highlights.getByRole('button', { name: 'Remover' }).click();
    assert.equal(await highlights.getByRole('textbox').count(), 0);
    await highlights.getByRole('button', { name: 'Adicionar destaque' }).click();
    assert.equal(await highlights.getByRole('textbox').innerText(), '');
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      for (const field of await risks.getByRole('textbox').all()) {
        const bounds = await field.boundingBox();
        assert.ok(bounds && bounds.width > 100 && bounds.x + bounds.width <= width);
      }
    }
    await page.emulateMedia({ media: 'print' });
    assert.equal(await highlights.getByRole('button', { name: 'Remover' }).isVisible(), false);
  } finally { await browser.close(); }
});
