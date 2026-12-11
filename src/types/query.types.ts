export interface SprintConfig {
  id: number;
  name?: string;
}

export interface ProjectConfig {
  project: string;
  sprint?: string;
  sprintsID: SprintConfig[];
  currentSprintNumber?: number | string;
  previousSprintNumber?: number | string;
}

interface QueryBase {
  id: string;
  queryCode: string;
  queryName: string;
  jql: string;
  project: { identifier: string; name: string };
}

export type WeeklyQueryType =
  'weekly-test-executions-dev' | 'weekly-test-executions-qua';
export type SprintQueryType = Exclude<
  QueryType,
  WeeklyQueryType | 'stories-carried-over'
>;

export interface SprintJqlQuery extends QueryBase {
  type: SprintQueryType;
  sprint: SprintConfig;
}

export interface WeeklyPeriod {
  start: string;
  endExclusive: string;
  timeZone: 'Europe/Lisbon';
}

export interface WeeklyJqlQuery extends QueryBase {
  type: WeeklyQueryType;
  sprint: null;
  period: WeeklyPeriod;
}

export interface CarriedOverJqlQuery extends QueryBase {
  type: 'stories-carried-over';
  sprint: null;
  sprintPair: { current: string; previous: string };
}

export type JqlQuery = SprintJqlQuery | WeeklyJqlQuery | CarriedOverJqlQuery;

export type QueryType =
  | 'stories-by-sprint'
  | 'stories-percent-story-points'
  | 'stories-with-tests'
  | 'stories-without-tests'
  | 'gtr-with-tests'
  | 'stories-ready-for-production'
  | 'stories-carried-over'
  | 'weekly-test-executions-dev'
  | 'weekly-test-executions-qua';
