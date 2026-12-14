(() => {
  // Cópias guardadas contêm as próprias edições; não devem herdar outros rascunhos.
  if (document.documentElement.dataset.savedCopy === 'true') return;
  const key = 'qa-sprint-report:notes:v1:' + location.pathname;
  const title = document.querySelector('.weekly-title');
  const notes = document.querySelector('.weekly-notes');
  const groups = [...document.querySelectorAll('[data-executive-group]')];
  const risks = document.querySelector('[data-risk-items]');
  const templates = groups.map(group => group.querySelector('.executive-item').cloneNode(true));
  const riskTemplate = risks.querySelector('tr').cloneNode(true);
  let customTitle = false;
  const strings = value => Array.isArray(value) && value.every(text => typeof text === 'string');
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && saved.version === 1 && typeof saved.notes === 'string' &&
      (saved.title === null || typeof saved.title === 'string') &&
      groups.every(group => strings(saved.groups?.[group.dataset.executiveGroup])) &&
      Array.isArray(saved.risks) && saved.risks.every(row => strings(row) && row.length === 2)) {
      if (saved.title !== null) { title.innerText = saved.title; customTitle = true; }
      notes.innerText = saved.notes;
      groups.forEach((group, index) => {
        const items = saved.groups[group.dataset.executiveGroup].map(text => {
          const item = templates[index].cloneNode(true);
          item.querySelector('[contenteditable]').innerText = text;
          return item;
        });
        group.querySelector('[data-executive-items]').replaceChildren(...items);
      });
      risks.replaceChildren(...saved.risks.map(values => {
        const row = riskTemplate.cloneNode(true);
        row.querySelectorAll('[contenteditable]').forEach((field, index) => { field.innerText = values[index]; });
        return row;
      }));
    }
  } catch { /* Um rascunho inválido não impede a edição. */ }

  function save() {
    try {
      localStorage.setItem(key, JSON.stringify({
        version: 1, title: customTitle ? title.innerText : null, notes: notes.innerText,
        groups: Object.fromEntries(groups.map(group => [group.dataset.executiveGroup,
          [...group.querySelectorAll('.executive-text')].map(field => field.innerText)])),
        risks: [...risks.querySelectorAll('tr')].map(row =>
          [...row.querySelectorAll('[contenteditable]')].map(field => field.innerText)),
      }));
    } catch {
      document.getElementById('action-status').textContent = 'Não foi possível guardar os textos no navegador. Use Guardar HTML para preservar uma cópia.';
    }
  }
  document.getElementById('report-content').addEventListener('input', event => {
    if (!(event.target instanceof Element) || !event.target.closest('.weekly-title, .weekly-notes, .executive-text, .risk-text')) return;
    if (title.contains(event.target)) customTitle = true;
    save();
  });
  document.getElementById('report-content').addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('[data-add-executive], [data-remove-executive], [data-add-risk], [data-remove-risk]')) save();
  });
})();
