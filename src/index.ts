#!/usr/bin/env node
import 'dotenv/config';
import { Command } from 'commander';
import { getAuthToken } from './auth/index.js';
import { setClient } from './github/client.js';
import { listCommand } from './commands/list.js';
import { reviewCommand } from './commands/review.js';
import { scheduleCommand } from './commands/schedule.js';
import { cancelCommand } from './commands/cancel.js';
import { statusCommand } from './commands/status.js';
import { daemonCommand } from './commands/daemon.js';
import { webCommand } from './commands/web.js';
import type { ScheduleStatus } from './scheduler/types.js';
import type { MergeMethod } from './github/merge.js';

const program = new Command();

program
  .name('prr')
  .description('GitHub PR Reviewer — review and schedule merges across all your repos')
  .version('1.0.0');

// Commands that require GitHub auth
async function withAuth(fn: () => Promise<void>): Promise<void> {
  const token = await getAuthToken();
  setClient(token);
  await fn();
}

program
  .command('list')
  .alias('ls')
  .description('List all open pull requests you are involved in')
  .action(() => withAuth(listCommand).catch(handleError));

program
  .command('review <pr>')
  .description('Show details, diff, reviews, and checks for a PR (e.g. owner/repo#123)')
  .action((pr: string) => withAuth(() => reviewCommand(pr)).catch(handleError));

program
  .command('schedule <pr> <datetime>')
  .description('Schedule a PR to be auto-merged (e.g. prr schedule owner/repo#123 2025-06-15T09:00:00)')
  .option('-m, --method <method>', 'Merge method: merge | squash | rebase', 'merge')
  .option('-a, --approvals <n>', 'Minimum required approvals', '1')
  .option('--no-checks', 'Skip CI check requirement')
  .action((pr: string, datetime: string, opts: { method: string; approvals: string; checks: boolean }) =>
    withAuth(() =>
      scheduleCommand(pr, datetime, {
        method: opts.method as MergeMethod,
        approvals: parseInt(opts.approvals, 10),
        noChecks: !opts.checks,
      })
    ).catch(handleError)
  );

program
  .command('cancel <id>')
  .description('Cancel a pending scheduled merge by its ID')
  .action((id: string) => cancelCommand(id).catch(handleError));

program
  .command('status')
  .description('Show all scheduled merges')
  .option('-f, --filter <status>', 'Filter by status: pending | merged | failed | cancelled')
  .action((opts: { filter?: string }) =>
    statusCommand(opts.filter as ScheduleStatus | undefined).catch(handleError)
  );

program
  .command('daemon')
  .description('Start the scheduler daemon — polls every minute and executes due merges')
  .action(() => withAuth(daemonCommand).catch(handleError));

program
  .command('web')
  .description('Start the web UI and open it in your browser')
  .option('-p, --port <port>', 'Port to listen on', '3847')
  .action((opts: { port: string }) =>
    withAuth(() => webCommand(parseInt(opts.port, 10))).catch(handleError)
  );

program.parse();

function handleError(err: unknown): void {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`\nError: ${msg}`);
  process.exit(1);
}
