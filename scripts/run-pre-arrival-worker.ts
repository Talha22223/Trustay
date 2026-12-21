import 'dotenv/config';
import { getPreArrivalReminderWorker } from '../src/server/container';

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const worker = getPreArrivalReminderWorker();
  const report = await worker.runSweep({
    dryRun,
    actorId: 'cli-pre-arrival-cron',
  });

  console.log('[worker:reminders] Sweep complete:', JSON.stringify(report, null, 2));
}

main().catch((err: unknown) => {
  console.error('[worker:reminders] Failed:', err);
  process.exit(1);
});
