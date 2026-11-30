/** Login: seletor comprovado no T2D. */
export const SELECTORS = { title: '#summary-val' };

/** Campos confirmados nas imagens da página da issue. */
export const STORY_SELECTORS = {
  type: '#type-val',
  storyPoints: '#customfield_10106-val',
} as const;

/** Exportação Better Excel fornecida nas imagens; evita IDs AJS dinâmicos. */
export const EXPORT_SELECTORS = {
  trigger: 'button.header-views',
  testRunsLink: 'a.aui-list-item-link[href*="/xls-view/35/render"]',
  testRunsName: 'XRay Issue Navigator with Test Runs',
} as const;

/** Seletores fornecidos nas imagens do menu Columns do Jira. */
export const COLUMN_SELECTORS = {
  trigger: '.column-picker-trigger',
  dialog: '#inline-dialog-column-picker-dialog',
  myDefaults: '#columns-chooser-user',
  searchInput: '#user-column-sparkler-input',
  suggestions: '#user-column-sparkler-suggestions',
  itemLabel: 'label.item-label',
  selectedOptions: '#user-column-sparkler',
  done: '.button-panel input[type="submit"][value="Done"]',
  cancel: '.button-panel .close-dialog',
} as const;

/** Deteção de resultados Jira; validar estes estados no ambiente corporativo. */
export const SEARCH_SELECTORS = {
  input: '#advanced-search',
  submit: 'button.search-button',
  resultLinks: 'table tbody tr a[href*="/browse/"]',
  empty: '.no-results, .no-results-message',
  error: '.navigator-body .aui-message-error, .navigator-body .error-message',
  loading: '.navigator-body [aria-busy="true"], #throbber-space .loading',
} as const;
