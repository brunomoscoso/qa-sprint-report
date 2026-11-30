/** Identificadores observados em output/inspection/columns.json. */
export const requiredColumns = [
  { name: 'Links', search: 'Linked Issues', value: 'issuelinks' },
  { name: 'T', search: 'Issue Type', value: 'issuetype' },
  { name: 'Key', search: 'Key', value: 'issuekey' },
  { name: 'P', search: 'Priority', value: 'priority' },
  { name: 'Story Points', search: 'Story Points', value: 'customfield_10106' },
  { name: 'Summary', search: 'Summary', value: 'summary' },
  { name: 'Status', search: 'Status', value: 'status' },
  { name: 'Resolution', search: 'Resolution', value: 'resolution' },
  { name: 'Sprint', search: 'Sprint', value: 'customfield_10105' },
  { name: 'Resolved', search: 'Resolved', value: 'resolutiondate' },
  { name: 'Assignee', search: 'Assignee', value: 'assignee' },
  { name: 'Components', search: 'Component/s', value: 'components' },
  { name: 'Tests association with a Test Execution', search: 'Tests association with a Test Execution', value: 'customfield_10723' },
  { name: 'Test Environments', search: 'Test Environments', value: 'customfield_10733' },
  { name: 'Customer Account', search: 'Customer Account', value: 'customfield_10503' },
] as const;
