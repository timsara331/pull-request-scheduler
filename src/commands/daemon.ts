import { startDaemon } from '../scheduler/engine.js';

export async function daemonCommand(): Promise<void> {
  process.on('SIGINT', () => {
    console.log('\nDaemon stopped.');
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    console.log('\nDaemon stopped.');
    process.exit(0);
  });

  startDaemon();

  // Keep alive
  await new Promise<never>(() => {});
}
