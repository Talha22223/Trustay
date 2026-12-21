import 'dotenv/config';
import { getRetentionPurgeService } from '../src/server/container';

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const service = getRetentionPurgeService();
  const report = await service.runRetentionPurge({
    dryRun,
    actorId: 'cli-retention-cron',
  });

  console.log('[retention-purge] Completed:', JSON.stringify(report, null, 2));
  if (report.failedDeletionsCount > 0) {
    process.exitCode = 1;
  }
}

main().catch((err: unknown) => {
  console.error('[retention-purge] Failed:', err);
  process.exit(1);
});
