/** A sprint atual é a de maior número entre os filtros da JQL guardada. */
export function currentSprintFromJql(jql: string) {
  const candidates = [...jql.matchAll(/\bsprint\s+in\s*\(\s*"((?:\\.|[^"\\])*)"\s*\)/gi)].flatMap(match => {
    const name = match[1]!.replace(/\\(["\\])/g, '$1');
    const parts = /^(.*)_(\d+)$/.exec(name);
    if (!parts) return [];
    return [{ currentSprint: name, sprintPrefix: parts[1]!, currentSprintNumber: Number(parts[2]) }];
  });
  return candidates.sort((a, b) => b.currentSprintNumber - a.currentSprintNumber)[0] ?? null;
}
