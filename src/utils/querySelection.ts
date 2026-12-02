import type { JiraQuery } from '../config/queries.js';

export function selectQueries(queries: JiraQuery[], args: string[]) {
  const folders: string[] = [], projects: string[] = [], ids: string[] = [];
  let list = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === '--verbose') continue;
    if (arg === '--list') { list = true; continue; }
    const target = arg === '--query' ? folders : arg === '--project' ? projects : arg === '--id' ? ids : null;
    if (!target) throw new Error(`Opção desconhecida: ${arg}. Use --query, --project, --id, --list ou --verbose.`);
    const value = args[++i];
    if (!value || value.startsWith('--')) throw new Error(`Indique um valor para ${arg}.`);
    target.push(value);
  }
  for (const [values, available, label] of [
    [folders, queries.map(q => q.folder), 'consulta'],
    [projects, queries.map(q => q.project), 'projeto'],
    [ids, queries.map(q => q.id), 'ID'],
  ] as const) {
    for (const value of values) if (!available.includes(value)) throw new Error(`${label} não encontrado: ${value}. Consulte --list.`);
  }
  const selected = queries.filter(q => (!folders.length || folders.includes(q.folder)) &&
    (!projects.length || projects.includes(q.project)) && (!ids.length || ids.includes(q.id)));
  if (!selected.length) throw new Error('Nenhuma consulta corresponde aos filtros. Consulte --list.');
  return { queries: selected, list };
}
