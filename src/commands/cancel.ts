import chalk from 'chalk';
import { cancelSchedule, getSchedule } from '../scheduler/store.js';

export async function cancelCommand(id: string): Promise<void> {
  const schedule = getSchedule(id);
  if (!schedule) {
    console.error(chalk.red(`Schedule not found: ${id}`));
    process.exit(1);
  }
  if (schedule.status !== 'pending') {
    console.error(chalk.red(`Cannot cancel schedule with status "${schedule.status}". Only pending schedules can be cancelled.`));
    process.exit(1);
  }

  cancelSchedule(id);
  console.log(chalk.green(`✓ Cancelled schedule ${chalk.dim(id)}`));
  console.log(chalk.dim(`  ${schedule.owner}/${schedule.repo} #${schedule.prNumber} — was scheduled for ${new Date(schedule.mergeAt).toLocaleString()}`));
}
