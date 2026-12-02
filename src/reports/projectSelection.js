(() => {
  const toggles = [...document.querySelectorAll('[data-project-toggle]')];
  const queryToggle = document.getElementById('show-queries');
  function updateQueries() {
    queryToggle.toggleAttribute('checked', queryToggle.checked);
    document.querySelectorAll('[data-query-list]').forEach(section => {
      section.hidden = !queryToggle.checked;
    });
  }
  queryToggle.addEventListener('change', updateQueries);
  updateQueries();
  function updateProjects() {
    const selected = new Set(toggles.filter(input => input.checked).map(input => input.value));
    // Persistir os atributos permite reabrir o HTML guardado com a mesma seleção.
    toggles.forEach(input => input.toggleAttribute('checked', input.checked));
    document.querySelectorAll('[data-project]').forEach(section => {
      section.hidden = !selected.has(section.dataset.project);
    });
    document.getElementById('empty-project-selection').hidden = selected.size > 0;
    document.getElementById('project-count').textContent = `${selected.size} de ${toggles.length} projetos selecionados`;
    document.getElementById('copy').disabled = selected.size === 0;
  }
  toggles.forEach(input => input.addEventListener('change', updateProjects));
  document.getElementById('select-all-projects').onclick = () => {
    toggles.forEach(input => { input.checked = true; });
    updateProjects();
  };
  document.getElementById('clear-projects').onclick = () => {
    toggles.forEach(input => { input.checked = false; });
    updateProjects();
  };
  updateProjects();
})();
