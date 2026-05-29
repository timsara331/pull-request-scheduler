import chalk from 'chalk';
import { startServer } from '../web/server.js';
import { startDaemon } from '../scheduler/engine.js';

export async function webCommand(port: number): Promise<void> {
  await startServer(port);

  // Start the merge scheduler in the same process — no separate `prr daemon` needed
  startDaemon();

  console.log(chalk.green(`\n✓ PRR web UI running at http://localhost:${port}`));
  console.log(chalk.dim('  Merge scheduler is active — checking every minute for due merges.'));
  console.log(chalk.dim('  Press Ctrl+C to stop.\n'));

  try {
    const { default: open } = await import('open');
    await open(`http://localhost:${port}`);
  } catch {
    // ignore if open fails
  }

  process.on('SIGINT', () => {
    console.log('\nStopping.');
    process.exit(0);
  });

  // Keep alive
  await new Promise<never>(() => {});
}
