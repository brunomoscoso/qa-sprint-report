import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';
import { requiredColumns } from '../src/config/columns.js';
import { ensureRequiredColumns } from '../src/services/jiraColumns.js';

test('aplica colunas após recriar sugestões e aceita Done como input ou button', async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    for (const control of ['<input type="submit" value="Done">', '<button>Done</button>']) {
      await page.setContent(fixture(control));
      await ensureRequiredColumns(page, { uiTimeout: 2000 });
      assert.equal(await page.locator('#inline-dialog-column-picker-dialog').isVisible(), false);
      assert.equal(await page.locator('#user-column-sparkler').evaluate((el: HTMLSelectElement) => el.selectedOptions.length), requiredColumns.length);
      assert.equal(await page.locator('body').getAttribute('data-applied'), 'yes');
    }
  } finally { await browser.close(); }
});

test('distingue botão indisponível de menu que não fecha após Done', async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(fixture('<button disabled>Done</button>'));
    await assert.rejects(ensureRequiredColumns(page, { uiTimeout: 500 }), /Não foi possível clicar em Done/);
    assert.equal(await page.locator('#inline-dialog-column-picker-dialog').isVisible(), false);
    await page.setContent(fixture('<button>Done</button>', false));
    await assert.rejects(ensureRequiredColumns(page, { uiTimeout: 500 }), /Done foi clicado, mas o menu de colunas não fechou/);
  } finally { await browser.close(); }
});

function fixture(control: string, closeOnDone = true): string {
  return `<button class="column-picker-trigger">Columns</button>
    <div id="inline-dialog-column-picker-dialog" hidden>
      <button id="columns-chooser-user" class="active">My Defaults</button>
      <input id="user-column-sparkler-input">
      <select id="user-column-sparkler" multiple hidden>${requiredColumns.map((column, i) =>
        `<option value="${column.value}" ${i ? 'selected' : ''}>${column.name}</option>`).join('')}</select>
      <div id="user-column-sparkler-suggestions"><label class="item-label"><input type="checkbox" value="issuelinks">Linked Issues</label></div>
      <div hidden><input type="submit" value="Done"></div>
      <div class="button-panel">${control}<button class="close-dialog">Cancel</button></div>
    </div><script>(() => {
      const dialog = document.querySelector('#inline-dialog-column-picker-dialog');
      document.querySelector('.column-picker-trigger').onclick = () => dialog.hidden = false;
      document.querySelector('.close-dialog').onclick = () => dialog.hidden = true;
      document.querySelector('input[type="checkbox"]').onchange = () => {
        document.querySelector('option').selected = true;
        document.querySelector('#user-column-sparkler-suggestions').innerHTML = '';
      };
      document.querySelector('.button-panel').firstElementChild.onclick = () => {
        document.body.dataset.applied = 'yes';
        if (${closeOnDone}) dialog.hidden = true;
      };
    })();</script>`;
}
