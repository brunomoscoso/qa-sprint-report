(() => {
  const risks = document.querySelector('.risks-summary');
  risks.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest('[data-remove-risk]')) {
      event.target.closest('tr').remove();
      return;
    }
    if (!event.target.closest('[data-add-risk]')) return;
    const row = document.createElement('tr');
    for (const label of ['Risco', 'Mitigação']) {
      const cell = document.createElement('td');
      const text = document.createElement('div');
      text.className = 'risk-text';
      text.contentEditable = 'true';
      text.setAttribute('role', 'textbox');
      text.setAttribute('aria-multiline', 'true');
      text.setAttribute('aria-label', label);
      cell.appendChild(text);
      row.appendChild(cell);
    }
    const actions = document.createElement('div');
    actions.className = 'risk-edit';
    const mitigation = row.lastElementChild;
    actions.appendChild(mitigation.firstElementChild);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Remover');
    remove.title = 'Remover';
    remove.setAttribute('data-remove-risk', '');
    remove.setAttribute('data-email-control', '');
    actions.appendChild(remove);
    mitigation.appendChild(actions);
    risks.querySelector('[data-risk-items]').appendChild(row);
    row.querySelector('[contenteditable]').focus();
  });
  document.querySelectorAll('[data-executive-group]').forEach(group => {
    group.addEventListener('click', event => {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest('[data-remove-executive]')) {
        event.target.closest('.executive-item').remove();
        return;
      }
      if (!event.target.closest('[data-add-executive]')) return;
      const row = document.createElement('div');
      row.className = 'executive-item';
      const text = document.createElement('div');
      text.className = 'executive-text';
      text.contentEditable = 'true';
      text.setAttribute('role', 'textbox');
      text.setAttribute('aria-multiline', 'true');
      text.setAttribute('aria-label', group.querySelector('h3').textContent);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.setAttribute('aria-label', 'Remover');
      remove.title = 'Remover';
      remove.setAttribute('data-remove-executive', '');
      remove.setAttribute('data-email-control', '');
      row.append(text, remove);
      group.querySelector('[data-executive-items]').appendChild(row);
      text.focus();
    });
  });
})();
