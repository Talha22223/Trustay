import 'dotenv/config';
import crypto from 'node:crypto';
import { getStayService } from '@/server/container';

async function main(): Promise<void> {
  const code = process.argv[2]?.trim() || 'TS-2215-LIVE';
  const result = await getStayService().resetBookingForDemo(
    code,
    'cli-demo-reset',
    { refreshDates: true },
    { requestId: `cli_reset_${crypto.randomUUID()}` }
  );

  console.log(
    JSON.stringify(
      {
        status: 'reset_complete',
        reservationCode: result.booking.reservationCode,
        bookingStatus: result.booking.status,
        checkInDate: result.booking.checkInDate,
        checkOutDate: result.booking.checkOutDate,
        numGuests: result.booking.numGuests,
        preferredLang: result.booking.preferredLang,
        removedFilesCount: result.removedFilesCount,
        stayUrl: result.stayUrl,
      },
      null,
      2
    )
  );
  process.exit(0);
}

main().catch((err: unknown) => {
  console.error('[demo:reset] Failed:', err);
  process.exit(1);
});
