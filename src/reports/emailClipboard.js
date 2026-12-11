// Como no T2D: HTML com estilos inline e espaçamento por células para Outlook.
function createEmailClipboardHtml(source, selectedRange) {
  const clone = source.cloneNode(true);
  const originals = [source, ...source.querySelectorAll('*')];
  const copies = [clone, ...clone.querySelectorAll('*')];
  const properties = ['font-family', 'font-size', 'font-weight', 'font-style', 'color',
    'background-color', 'line-height', 'text-align', 'text-decoration', 'vertical-align',
    'white-space', 'word-break', 'padding', 'margin', 'border', 'border-collapse'];
  originals.forEach((element, index) => {
    const style = getComputedStyle(element);
    properties.forEach(property => copies[index].style.setProperty(property, style.getPropertyValue(property)));
    // O fundo das linhas deve ficar nas células para sobreviver à colagem.
    if (element.matches('td, th') && style.backgroundColor === 'rgba(0, 0, 0, 0)') {
      copies[index].style.backgroundColor = getComputedStyle(element.parentElement).backgroundColor;
    }
  });
  let content = clone;
  if (selectedRange) {
    // Mapeia os limites da seleção para o clone antes de converter o layout.
    function clonedNode(node) {
      const indices = [];
      while (node !== source) {
        indices.unshift(Array.prototype.indexOf.call(node.parentNode.childNodes, node));
        node = node.parentNode;
      }
      return indices.reduce((parent, index) => parent.childNodes[index], clone);
    }
    const range = document.createRange();
    range.setStart(clonedNode(selectedRange.startContainer), selectedRange.startOffset);
    range.setEnd(clonedNode(selectedRange.endContainer), selectedRange.endOffset);
    content = document.createElement('div');
    content.appendChild(range.cloneContents());
  }
  content.querySelectorAll('script, button, [data-email-control], [hidden]').forEach(element => element.remove());
  content.querySelectorAll('.table-scroll').forEach(element => element.replaceWith(...element.childNodes));
  function table() {
    const result = document.createElement('table');
    result.setAttribute('role', 'presentation');
    result.setAttribute('width', '100%');
    result.setAttribute('cellpadding', '0');
    result.setAttribute('cellspacing', '0');
    result.style.cssText = 'width:100%;border-collapse:collapse;border:0;margin:0;font-family:Arial,Helvetica,sans-serif;';
    return result;
  }
  function spacer(height) {
    const result = table();
    const cell = result.insertRow().insertCell();
    cell.setAttribute('height', String(height));
    cell.setAttribute('style', 'padding:0;border:0;font-size:1px;height:' + height + 'px;line-height:' + height + 'px;mso-line-height-rule:exactly;');
    cell.textContent = '\u00a0';
    return result;
  }
  // Ctrl+C de linhas/células também precisa de uma tabela exterior válida.
  if ([...content.children].some(child => child.matches('tr, td, th, tbody, thead, tfoot'))) {
    const result = table();
    result.removeAttribute('role');
    const target = [...content.children].some(child => child.matches('td, th')) ? result.insertRow() : result;
    target.append(...content.childNodes);
    content.appendChild(result);
  }
  content.querySelectorAll('.cards, .metadata, .section-heading').forEach(layout => {
    const result = table();
    const row = result.insertRow();
    const children = [...layout.children];
    children.forEach(child => {
      const cell = row.insertCell();
      cell.setAttribute('width', (100 / children.length) + '%');
      cell.style.cssText = 'vertical-align:top;padding:8px;border:0;';
      if (child.classList.contains('card')) {
        cell.style.backgroundColor = child.style.backgroundColor;
        cell.style.border = child.style.border;
        cell.style.padding = '16px';
        const label = child.querySelector('span');
        if (label) label.after(document.createElement('br'));
      } else if (layout.classList.contains('metadata')) {
        child.querySelector('span')?.after(document.createElement('br'));
      }
      cell.appendChild(child);
    });
    layout.replaceWith(result);
    result.after(spacer(16));
  });
  content.querySelectorAll('h2').forEach(title => {
    title.style.margin = '0';
    if (!title.closest('.project-heading')) title.after(spacer(10));
  });
  content.querySelectorAll('.panel').forEach(panel => {
    const result = table();
    const cell = result.insertRow().insertCell();
    cell.style.cssText = 'padding:16px;border:1px solid #dfe5ef;vertical-align:top;background-color:#ffffff;';
    cell.append(...panel.childNodes);
    panel.replaceWith(result);
    result.after(spacer(20));
  });
  content.querySelectorAll('table').forEach(element => {
    element.setAttribute('width', '100%');
    element.setAttribute('cellspacing', '0');
    element.setAttribute('cellpadding', '0');
    element.style.width = '100%';
    element.style.borderCollapse = 'collapse';
    // CSSStyleDeclaration elimina propriedades MSO desconhecidas pelo navegador.
    element.setAttribute('style', element.style.cssText + ';mso-table-lspace:0pt;mso-table-rspace:0pt;');
  });
  content.style.cssText = 'font:11px/1.5 Arial,Helvetica,sans-serif;color:#172b4d;background-color:white;width:100%;';
  content.setAttribute('data-olk-copy-source', 'MessageBody');
  return content.outerHTML;
}

const reportContent = document.getElementById('report-content');
const copyStatus = document.getElementById('action-status');
document.getElementById('copy').textContent = 'Copiar para Outlook';
let copySource = null;
let clipboardFormatted = false;
document.addEventListener('copy', event => {
  const selection = window.getSelection();
  if (!event.clipboardData || !selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  if (!reportContent.contains(range.startContainer) || !reportContent.contains(range.endContainer)) return;
  try {
    event.clipboardData.setData('text/html', createEmailClipboardHtml(copySource || reportContent, copySource ? undefined : range));
    event.clipboardData.setData('text/plain', copySource ? copySource.innerText : selection.toString());
    event.preventDefault();
    clipboardFormatted = true;
  } catch {
    copyStatus.textContent = 'Não foi possível preparar a formatação para Outlook.';
  }
});

function copyReportSection(source) {
  const selection = window.getSelection();
  const previous = [...Array(selection.rangeCount)].map((_, index) => selection.getRangeAt(index).cloneRange());
  const range = document.createRange();
  range.selectNodeContents(source);
  selection.removeAllRanges();
  selection.addRange(range);
  copySource = source;
  clipboardFormatted = false;
  try {
    copyStatus.textContent = document.execCommand('copy') && clipboardFormatted
      ? 'Relatório copiado com formatação. Cole no Outlook com Ctrl+V.'
      : 'Não foi possível copiar. Selecione o conteúdo e use Ctrl+C.';
  } catch {
    copyStatus.textContent = 'Não foi possível copiar. Selecione o conteúdo e use Ctrl+C.';
  } finally {
    copySource = null;
    selection.removeAllRanges();
    previous.forEach(saved => selection.addRange(saved));
  }
}
document.getElementById('copy').onclick = () => copyReportSection(reportContent);
