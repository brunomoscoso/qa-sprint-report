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
export const projectConfigs: readonly Partial<SprintConfig>[] = [
  {
    project: 'ITMF_INTEGRAÇÃO_DXC_MFINTA',
    sprint: 'ITMF_INT_DXC',
    sprintsID: [{ id: 5021 }],
    currentSprintNumber: '2612',
    previousSprintNumber: '2611',
    sprintStart: '2026-11-26',
    sprintEnd: '2026-12-26',
  },
  {
    project: 'ITMF_INTEGRAÇÃO_NTT_MFINTC', 
    sprint: 'ITMF_INTEGRAÇÃO_NTT',
    sprintsID: [{ id: 4696 }], 
    currentSprintNumber: '2612', 
    previousSprintNumber: '2611', 
    sprintStart: '2026-11-26', 
    sprintEnd: '2026-12-26',
  },
  {
    project: 'Applicat.Deliv.and Optimization',
    sprint: 'DO_SE',
    sprintsID: [{ id: 5024 }],
    currentSprintNumber: '2612_01',
    previousSprintNumber: '2611_03',
    sprintStart: '2026-12-02',
    sprintEnd: '2026-12-16',
  },
];

export const sprints: readonly SprintConfig[] = configuredProjects(projectConfigs);
