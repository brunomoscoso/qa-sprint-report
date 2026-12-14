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
    jql: `project = "${project}" AND issuetype = "Test Execution" AND resolution != Cancelled AND resolutiondate >= "${period.start} 00:00" AND resolutiondate <= "${period.end} 23:59" AND summary ~ Dev`,
    period,
  };
}
