import chalk from 'chalk';
import Table from 'cli-table3';
import { listSchedules } from '../scheduler/store.js';
import type { ScheduleStatus } from '../scheduler/types.js';

const STATUS_COLORS: Record<ScheduleStatus, (s: string) => string> = {
  pending: chalk.yellow,
  merged: chalk.green,
  failed: chalk.red,
  cancelled: chalk.gray,
};

export async function statusCommand(filter?: ScheduleStatus): Promise<void> {
  const schedules = listSchedules(filter);

  if (schedules.length === 0) {
    const msg = filter ? `No ${filter} scheduled merges.` : 'No scheduled merges found.';
    console.log(chalk.yellow(msg));
    return;
  }

  const table = new Table({
    head: [
      chalk.bold('ID'),
      chalk.bold('PR'),
      chalk.bold('Merge At'),
      chalk.bold('Method'),
      chalk.bold('Status'),
      chalk.bold('Notes'),
    ],
    colWidths: [10, 26, 22, 9, 11, 30],
    style: { head: [], border: ['gray'] },
    wordWrap: true,
  });

  for (const s of schedules) {
    const colorFn = STATUS_COLORS[s.status] ?? chalk.white;
    table.push([
      chalk.dim(s.id.slice(0, 8)),
      chalk.cyan(`${s.owner}/${s.repo}`) + '\n' + chalk.dim(`#${s.prNumber}`),
      new Date(s.mergeAt).toLocaleString(),
      s.mergeMethod,
      colorFn(s.status),
      s.failureReason ? chalk.red(s.failureReason) : chalk.dim('—'),
    ]);
  }

  console.log(table.toString());
  console.log(chalk.dim(`\n${schedules.length} schedule${schedules.length !== 1 ? 's' : ''}`));
  console.log(chalk.dim('Use `prr cancel <id>` to cancel a pending schedule'));
}
