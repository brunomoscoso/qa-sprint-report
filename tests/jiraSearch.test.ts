import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';
import { executeJql } from '../src/services/jiraSearch.js';
import type { Settings } from '../src/config/environment.js';

test('preenche e clica Search, aguarda a atualização e rejeita erros de JQL', async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    await page.route('https://jira.example.test/**', route => route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><div class="navigator-body">
        <textarea id="advanced-search"></textarea>
        <button class="search-button">Search</button>
        <button class="column-picker-trigger">Columns</button>
        <button class="header-views">Export</button>
        <table><tbody><tr><td><a href="/browse/OLD-1">OLD-1</a></td></tr></tbody></table>
        <div class="aui-message-error" hidden>Invalid JQL</div>
        </div><script>
        document.querySelector('.search-button').onclick = () => {
          const jql = document.querySelector('textarea').value;
          if (jql === 'invalid') {
            document.querySelector('.aui-message-error').hidden = false;
            return;
          }
          const url = new URL(location.href);
          url.searchParams.set('jql', jql);
          history.replaceState({}, '', url);
          setTimeout(() => {
            document.querySelector('tbody').innerHTML =
              '<tr><td><a href="/browse/NEW-1">NEW-1</a></td></tr>';
          }, 250);
        };
        </script>`,
    }));
    const settings: Settings = {
      jiraUrl: 'https://jira.example.test', email: 'test@example.test', authIssue: '',
      delimiter: ',', encoding: 'utf8', uiTimeout: 3000, downloadTimeout: 3000,
    };
    const query = { id: 'test', folder: 'stories-by-sprint', project: 'Example', enabled: true, jql: 'project = "Example"' };
    await executeJql(page, query, settings);
    assert.equal(await page.locator('#advanced-search').inputValue(), query.jql);
    assert.equal(await page.locator('tbody').innerText(), 'NEW-1');
    // Uma segunda query com os mesmos resultados também tem de ser submetida.
    await executeJql(page, { ...query, jql: 'project = "Example" AND Sprint = 2' }, settings);
    assert.equal(new URL(page.url()).searchParams.get('jql'), 'project = "Example" AND Sprint = 2');
    assert.equal(await page.locator('tbody').innerText(), 'NEW-1');
    await assert.rejects(executeJql(page, { ...query, jql: 'invalid' }, settings), /Jira apresentou um erro.*Invalid JQL/);
  } finally {
    await browser.close();
  }
});
