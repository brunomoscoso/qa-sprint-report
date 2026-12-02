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
    const actions = document.createElement('td');
    actions.setAttribute('data-email-control', '');
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remover';
    remove.setAttribute('data-remove-risk', '');
    actions.appendChild(remove);
    row.appendChild(actions);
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
      const icon = document.createElement('span');
      icon.className = 'executive-icon';
      icon.textContent = group.dataset.icon;
      const text = document.createElement('div');
      text.className = 'executive-text';
      text.contentEditable = 'true';
      text.setAttribute('role', 'textbox');
      text.setAttribute('aria-multiline', 'true');
      text.setAttribute('aria-label', group.querySelector('h3').textContent);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remover';
      remove.setAttribute('data-remove-executive', '');
      remove.setAttribute('data-email-control', '');
      row.append(icon, text, remove);
      group.querySelector('[data-executive-items]').appendChild(row);
      text.focus();
    });
  });
})();
