import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const report = path.resolve(process.argv[2]);
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(pathToFileURL(report).href);
  await page.screenshot({ path: path.join(path.dirname(report), 'preview.png'), fullPage: true });
  assert.equal(await page.locator('h1').innerText(), 'Sprint Follow-up');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  assert.equal(download.suggestedFilename(), 'qa-sprint-follow-up.html');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(path.dirname(report), 'preview-mobile.png'), fullPage: true });
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  assert.ok(fits, 'O relatório não deve transbordar no telemóvel.');
  assert.deepEqual(errors, []);
  console.log('Preview desktop/mobile e download HTML verificados.');
} finally { await browser.close(); }
