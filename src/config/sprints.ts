import { configuredProjects } from '../utils/configuredProjects.js';

export interface SprintConfig {
  readonly project: string;
  readonly sprint: string;
  readonly sprintsID: readonly { readonly id: number }[];
  readonly sprintStart: string;
  readonly sprintEnd: string;
  readonly currentSprintNumber: number | string;
  readonly previousSprintNumber: number | string;
}

/** Dashboards apresentados nos links do relatório. */
export const dashboards = [
  { pageId: '', 
    description: 'Dashboards de Controlo dos GTRs que estão no âmbito para Automação' },
  { pageId: '22609', 
    description: 'Dashboard para os Processos Críticos que devem ser Automatizados' },
  { pageId: '22911', 
    description: 'Dashboard para as APIs que podem ser automatizados' },
];


export const projectConfigs: readonly Partial<SprintConfig>[] = [
  {
    project: 'ITMF_INTEGRAÇÃO_DXC_MFINTA',
    sprint: 'ITMF_INT_DXC',
    sprintsID: [{ id: 5021 }],
    currentSprintNumber: '2612',
    previousSprintNumber: '2611',
    sprintStart: '2026-11-26',
    sprintEnd: '2026-12-26',
  }
];

export const sprints: readonly SprintConfig[] = configuredProjects(projectConfigs);
