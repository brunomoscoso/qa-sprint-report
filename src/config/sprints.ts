export interface SprintConfig {
  readonly project: string;
  readonly sprint: string;
  readonly sprintsID: readonly { readonly id: number }[];
  readonly currentSprintNumber: number;
  readonly previousSprintNumber: number;
}

/**
 * Parâmetros usados pelos módulos JQL importados de IntegracaoFollowUp.
 * Os números de Sprint são configurações explícitas, sem cálculos nesta etapa.
 */
export const sprints: readonly SprintConfig[] = [
  {
    project: 'ITMF_INTEGRAÇÃO_DXC_MFINTA',
    sprint: 'ITMF_INT_DXC',
    sprintsID: [{ id: 4693 }],
    currentSprintNumber: 2610,
    previousSprintNumber: 2611,
  },
];
