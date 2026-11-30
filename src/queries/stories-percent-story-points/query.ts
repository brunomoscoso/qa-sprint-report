import { validateProjects } from '../../utils/validation.utils.js';

export function buildJql(projectName: string, sprintId: number): string {
  validateProjects([{ project: projectName, sprintsID: [{ id: sprintId }] }]);
  const project = projectName
    .trim()
    .replaceAll('\\', '\\\\')
    .replaceAll('"', '\\"');
  return `project in ("${project}") and issuetype in (Story, Requirement, Feature) and Sprint = ${sprintId}`;
}
