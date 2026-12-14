import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

test('cópia Outlook envia HTML inline, tabelas, links e texto, incluindo seleção parcial', async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    const script = await readFile(new URL('../src/reports/emailClipboard.js', import.meta.url), 'utf8');
    const template = await readFile(new URL('../src/reports/template.html', import.meta.url), 'utf8');
    await page.setContent(template.replace('{{EXECUTIVE_SCRIPT}}', '').replace('{{EXECUTIVE_SUMMARY}}', '').replace('{{RISKS}}', '').replace('{{WEEKLY_INTRO}}', '').replace('{{PROJECT_SCRIPT}}', '').replace('{{PROJECT_CHOICES}}', '').replace('{{EMAIL_SCRIPT}}', script).replace('{{QUERIES}}', '')
      .replace('{{NOTES_SCRIPT}}', '').replace('{{DASHBOARD_LINKS}}', '')
      .replace('{{SECTIONS}}', `<section class="panel"><h2>DEV</h2><div class="cards"><div class="card"><span>SP</span><strong>5</strong></div><div class="card accent"><span>US</span><strong>1</strong></div></div><div class="table-scroll"><table><thead><tr><th>Story</th><th>SP</th></tr></thead><tbody><tr><td><a href="https://jira.example.test/browse/US-1">US-1</a></td><td>5</td></tr><tr><td>US-2</td><td>3</td></tr></tbody></table></div></section>`));
    const original = await page.locator('#report-content').innerHTML();
    await page.evaluate(() => {
      document.execCommand = () => {
        const data = new DataTransfer();
        document.dispatchEvent(new ClipboardEvent('copy', { clipboardData: data, cancelable: true }));
        (window as unknown as { copied: { html: string; text: string } }).copied = {
          html: data.getData('text/html'), text: data.getData('text/plain'),
        };
        return true;
      };
    });
    await page.locator('#copy').click();
    const copied = await page.evaluate(() => (window as unknown as { copied: { html: string; text: string } }).copied);
    assert.ok(copied.html.includes('data-olk-copy-source="MessageBody"'));
    assert.ok(copied.html.includes('mso-line-height-rule:exactly'));
    assert.ok(copied.html.includes('href="https://jira.example.test/browse/US-1"'));
    assert.ok(copied.html.includes('width="50%"'));
    assert.ok(!copied.html.includes('class="cards"'));
    assert.ok(!copied.html.includes('class="table-scroll"'));
    assert.ok(!copied.html.includes('<script'));
    assert.ok(copied.text.includes('US-1'));
    assert.equal(await page.locator('#report-content').innerHTML(), original);
    const partial = await page.evaluate(() => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('#report-content tbody')!);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      document.execCommand('copy');
      return (window as unknown as { copied: { html: string; text: string } }).copied;
    });
    assert.ok(partial.html.includes('<table'));
    assert.ok(partial.html.includes('US-1'));
    assert.ok(!partial.html.includes('<h2'));
    // O HTML colado tem de se apresentar sem o CSS do relatório.
    await page.setContent(copied.html);
    assert.equal(await page.locator('a').innerText(), 'US-1');
    assert.equal(await page.locator('th').first().evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(233, 240, 249)');
  } finally { await browser.close(); }
});
