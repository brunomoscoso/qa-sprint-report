import { validateProjects } from '../../utils/validation.utils.js';

export function buildJql(projectName: string, sprintId: number): string {
  validateProjects([{ project: projectName, sprintsID: [{ id: sprintId }] }]);
  const project = projectName
    .trim()
    .replaceAll('\\', '\\\\')
    .replaceAll('"', '\\"');
  return `project in ("${project}") and type = Story and Sprint = ${sprintId} and status in ("Done", "Accepted", "Ready for Production")`;
}
