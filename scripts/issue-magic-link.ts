import 'dotenv/config';
import { getStayService } from '../src/server/container';

async function main(): Promise<void> {
  const reservationCode = process.argv[2]?.trim();
  if (!reservationCode) {
    console.error('Usage: npm run qr:issue -- <RESERVATION_CODE>');
    process.exit(1);
  }

  const service = getStayService();
  const qr = await service.generateBookingQr(reservationCode);

  console.log('Reservation Code:', qr.reservationCode);
  console.log('Signed Stay URL :', qr.stayUrl);
  console.log('Magic Token     :', qr.magicToken);
}

main().catch((err: unknown) => {
  console.error('[qr:issue] Failed:', err);
  process.exit(1);
});
