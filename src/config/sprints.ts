import { configuredProjects } from '../utils/configuredProjects.js';

export interface SprintConfig {
  readonly project: string;
  readonly sprint: string;
  readonly sprintsID: readonly { readonly id: number }[];
  readonly sprintStart: string;
  readonly sprintEnd: string;
  readonly currentSprintNumber: number;
  readonly previousSprintNumber: number;
}
export const projectConfigs: readonly Partial<SprintConfig>[] = [
  {
    project: 'ITMF_INTEGRAÇÃO_DXC_MFINTA',
    sprint: 'ITMF_INT_DXC',
    sprintsID: [{ id: 5021 }],
    currentSprintNumber: 2612,
    previousSprintNumber: 2611,
    sprintStart: '2026-11-26',
    sprintEnd: '2026-12-26',
  },
  {
    project: 'ITMF_INTEGRAÇÃO_NTT_MFINTC', 
    sprint: 'ITMF_INTEGRAÇÃO_NTT',
    sprintsID: [{ id: 4696 }], 
    currentSprintNumber: 2612, 
    previousSprintNumber: 2611, 
    sprintStart: '2026-11-26', 
    sprintEnd: '2026-12-26',
  },
  {
    project: 'NOME_DO_PROJETO_3',
    sprint: 'PREFIXO_DA_SPRINT_3',
    sprintsID: [{ id: 0 }],
    currentSprintNumber: 0,
    previousSprintNumber: 0,
    sprintStart: 'YYYY-MM-DD',
    sprintEnd: 'YYYY-MM-DD',
  },
];

export const sprints: readonly SprintConfig[] = configuredProjects(projectConfigs);
