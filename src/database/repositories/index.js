import { createUsersRepo } from './users.js';
import { createGroupsRepo } from './groups.js';
import { createMessagesRepo } from './messages.js';
import { createRemindersRepo } from './reminders.js';
import { createStatsRepo } from './stats.js';
import { createCallsRepo } from './calls.js';
import { createWorkflowsRepo } from './workflows.js';

export function createRepositories(db) {
  return {
    users: createUsersRepo(db),
    groups: createGroupsRepo(db),
    messages: createMessagesRepo(db),
    reminders: createRemindersRepo(db),
    stats: createStatsRepo(db),
    calls: createCallsRepo(db),
    workflows: createWorkflowsRepo(db),
  };
}
