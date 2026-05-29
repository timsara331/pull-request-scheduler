import cron from 'node-cron';
import { findDueSchedules, updateScheduleStatus } from './store.js';
import { validateMerge, executeMerge } from '../github/merge.js';

let running = false;

async function checkDueMerges(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const due = findDueSchedules();
    if (due.length === 0) return;

    console.log(`[${new Date().toISOString()}] Checking ${due.length} due scheduled merge(s)...`);

    for (const schedule of due) {
      const tag = `[${schedule.owner}/${schedule.repo}#${schedule.prNumber}]`;
      try {
        const validation = await validateMerge({
          owner: schedule.owner,
          repo: schedule.repo,
          prNumber: schedule.prNumber,
          mergeMethod: schedule.mergeMethod,
          minApprovals: schedule.minApprovals,
          requireAllChecks: schedule.requireAllChecks,
        });

        if (!validation.canMerge) {
          console.log(`${tag} Cannot merge: ${validation.reason}`);
          updateScheduleStatus(schedule.id, 'failed', validation.reason);
          continue;
        }

        await executeMerge({
          owner: schedule.owner,
          repo: schedule.repo,
          prNumber: schedule.prNumber,
          mergeMethod: schedule.mergeMethod,
          minApprovals: schedule.minApprovals,
          requireAllChecks: schedule.requireAllChecks,
        });

        updateScheduleStatus(schedule.id, 'merged');
        console.log(`${tag} Merged successfully (method: ${schedule.mergeMethod})`);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`${tag} Merge failed: ${message}`);
        updateScheduleStatus(schedule.id, 'failed', message);
      }
    }
  } finally {
    running = false;
  }
}

export function startDaemon(): void {
  console.log(`[${new Date().toISOString()}] PRR daemon started. Checking for due merges every minute.`);

  // Run once immediately on start to catch any overdue merges
  checkDueMerges().catch(console.error);

  // Then run every minute
  cron.schedule('* * * * *', () => {
    checkDueMerges().catch(console.error);
  });
}
