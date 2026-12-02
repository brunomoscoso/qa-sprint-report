import { getSprintPeriod, type SprintDates } from '../../utils/sprintPeriod.js';
import { validateProjects } from '../../utils/validation.utils.js';

export function buildQuery(projectName: string, dates: SprintDates) {
  validateProjects([{ project: projectName, sprintsID: [] }]);
  const project = projectName
    .trim()
    .replaceAll('\\', '\\\\')
    .replaceAll('"', '\\"');
  const period = getSprintPeriod(dates);
  return {
    jql: `project = "${project}" AND issuetype = "Test Execution" AND resolution != Cancelled AND resolutiondate >= ${period.start} AND resolutiondate < ${period.endExclusive} AND summary ~ Dev`,
    period,
  };
}
