import chalk from 'chalk';
import { parseISO, isValid, isFuture } from 'date-fns';
import { createSchedule } from '../scheduler/store.js';
import type { MergeMethod } from '../github/merge.js';

function parsePrRef(ref: string): { owner: string; repo: string; number: number } | null {
  const match = ref.match(/^([^/]+)\/([^#\s]+)[#\s](\d+)$/);
  if (!match) return null;
  return { owner: match[1]!, repo: match[2]!, number: parseInt(match[3]!, 10) };
}

export interface ScheduleOptions {
  method: MergeMethod;
  approvals: number;
  noChecks: boolean;
}

export async function scheduleCommand(
  prRef: string,
  datetime: string,
  options: ScheduleOptions
): Promise<void> {
  const parsed = parsePrRef(prRef);
  if (!parsed) {
    console.error(chalk.red('Invalid PR reference. Use format: owner/repo#123'));
    process.exit(1);
  }

  const mergeAt = parseISO(datetime);
  if (!isValid(mergeAt)) {
    console.error(chalk.red(`Invalid datetime: "${datetime}". Use ISO 8601 format, e.g. 2025-06-15T09:00:00`));
    process.exit(1);
  }
  if (!isFuture(mergeAt)) {
    console.error(chalk.red('Scheduled merge time must be in the future.'));
    process.exit(1);
  }

  const schedule = createSchedule({
    owner: parsed.owner,
    repo: parsed.repo,
    prNumber: parsed.number,
    mergeAt: mergeAt.toISOString(),
    mergeMethod: options.method,
    minApprovals: options.approvals,
    requireAllChecks: !options.noChecks,
  });

  console.log('\n' + chalk.green('✓ Merge scheduled!'));
  console.log(chalk.dim('─'.repeat(50)));
  console.log(`  ${chalk.bold('PR:')}      ${parsed.owner}/${parsed.repo} #${parsed.number}`);
  console.log(`  ${chalk.bold('Merge at:')} ${mergeAt.toLocaleString()}`);
  console.log(`  ${chalk.bold('Method:')}  ${options.method}`);
  console.log(`  ${chalk.bold('Min approvals:')} ${options.approvals}`);
  console.log(`  ${chalk.bold('Require CI:')} ${!options.noChecks ? 'yes' : 'no'}`);
  console.log(`  ${chalk.bold('ID:')}      ${chalk.dim(schedule.id)}`);
  console.log('\n' + chalk.dim('Run `prr daemon` in the background to process scheduled merges.'));
  console.log(chalk.dim('Use `prr status` to view pending schedules.\n'));
}
