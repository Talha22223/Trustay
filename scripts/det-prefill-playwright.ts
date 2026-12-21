/**
 * TruStay Dubai DET / Holiday Homes 2.0 — Assisted Playwright Fallback Script
 *
 * Scoped strictly to: https://hh.det.gov.ae/Client/Checkin/AddCheckin
 *
 * HUMAN-IN-THE-LOOP GUARANTEE:
 * - Launches a visible Chromium/Chrome window so staff can log in and complete
 *   any OTP or CAPTCHA directly.
 * - Fetches verified booking/guest JSON from TruStay using a short-lived Staff
 *   Session Token (issued via POST /api/staff/session).
 * - Populates Unit Code, Guest Name, Document Type/Number, Nationality, DOB,
 *   Expiry Date, and Check-in/Check-out Dates ONLY after operator confirmation.
 * - Leaves OTP/CAPTCHA and final Save strictly to human review.
 *
 * Usage:
 *   STAFF_SESSION_TOKEN="<30-min-token>" TRUSTAY_API_URL="http://localhost:3000" \
 *     npm run det:prefill -- <BOOKING_ID_OR_RESERVATION_CODE>
 */

import 'dotenv/config';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { chromium } from 'playwright-core';
import type { DetBookingPrefillPayload } from '../src/types/domain';

const DET_CHECKIN_URL = 'https://hh.det.gov.ae/Client/Checkin/AddCheckin';

async function fetchVerifiedBooking(
  apiBaseUrl: string,
  staffToken: string,
  bookingIdOrCode: string
): Promise<DetBookingPrefillPayload> {
  const response = await fetch(
    `${apiBaseUrl.replace(/\/$/, '')}/api/det/bookings/${encodeURIComponent(
      bookingIdOrCode
    )}`,
    {
      headers: {
        Authorization: `Bearer ${staffToken}`,
      },
    }
  );

  const json = (await response.json()) as {
    prefill?: DetBookingPrefillPayload;
    error?: { message?: string };
  };

  if (!response.ok || !json.prefill) {
    throw new Error(
      json.error?.message ?? `TruStay API failed with HTTP ${response.status}`
    );
  }
  return json.prefill;
}

async function runAssistedPrefill(): Promise<void> {
  const bookingIdOrCode = process.argv[2]?.trim();
  const staffToken = process.env.STAFF_SESSION_TOKEN?.trim();
  const apiBaseUrl =
    process.env.TRUSTAY_API_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    'http://localhost:3000';

  if (!bookingIdOrCode || !staffToken) {
    console.error(
      'Usage: STAFF_SESSION_TOKEN=<token> npm run det:prefill -- <BOOKING_ID_OR_CODE>'
    );
    process.exit(1);
  }

  const prefill = await fetchVerifiedBooking(apiBaseUrl, staffToken, bookingIdOrCode);
  const primaryGuest = prefill.guests.find((g) => g.isPrimary) ?? prefill.guests[0];
  if (!primaryGuest) {
    throw new Error('No verified guest records found for this booking.');
  }

  console.log(
    `[det-prefill] Loaded ${prefill.reservationCode} · Unit ${prefill.detUnitCode} · Primary guest: ${primaryGuest.fullName}`
  );

  const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH?.trim() || undefined;
  const browser = await chromium.launch({
    headless: false,
    ...(executablePath ? { executablePath } : { channel: 'chrome' }),
  });

  const rl = readline.createInterface({ input, output });

  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(DET_CHECKIN_URL, { waitUntil: 'domcontentloaded' });

    console.log('\n[det-prefill] Browser opened at:', DET_CHECKIN_URL);
    console.log(
      '[det-prefill] Sign in to Dubai DET HH 2.0 and complete any OTP/CAPTCHA manually.'
    );
    await rl.question(
      'Press ENTER once the Add Check-in form is visible to populate verified guest fields... '
    );

    const docTypeLabel =
      primaryGuest.documentType === 'emirates_id' ? 'Emirates ID' : 'Passport';

    const pairs: Array<[string, string]> = [
      ['input[name*="UnitCode" i], input[id*="UnitCode" i]', prefill.detUnitCode],
      ['input[name*="FullName" i], input[id*="FullName" i]', primaryGuest.fullName],
      ['input[name*="FirstName" i], input[id*="FirstName" i]', primaryGuest.firstName],
      ['input[name*="LastName" i], input[id*="LastName" i]', primaryGuest.lastName],
      [
        'input[name*="DocumentNo" i], input[name*="DocumentNumber" i], input[name*="IdNumber" i]',
        primaryGuest.documentNumber,
      ],
      ['input[name*="Nationality" i]', primaryGuest.nationality],
      ['input[name*="DateOfBirth" i], input[name*="DOB" i]', primaryGuest.dateOfBirth],
      ['input[name*="Expiry" i], input[name*="Expiration" i]', primaryGuest.expiryDate],
      ['input[name*="CheckIn" i], input[name*="ArrivalDate" i]', prefill.checkInDate],
      ['input[name*="CheckOut" i], input[name*="DepartureDate" i]', prefill.checkOutDate],
    ];

    for (const [selector, value] of pairs) {
      const locator = page.locator(selector).first();
      if ((await locator.count()) > 0 && (await locator.isVisible())) {
        await locator.fill(value);
      }
    }

    const docTypeSelect = page
      .locator('select[name*="DocumentType" i], select[name*="IdType" i]')
      .first();
    if ((await docTypeSelect.count()) > 0 && (await docTypeSelect.isVisible())) {
      await docTypeSelect.selectOption({ label: docTypeLabel }).catch(() => undefined);
    }

    console.log(
      '\n[det-prefill] Pre-fill complete! Review every field, solve any CAPTCHA/OTP, and click Save manually in the browser.'
    );
    const confirm = await rl.question(
      'After clicking Save on hh.det.gov.ae, type "yes" to mark det_registered=true in TruStay (or ENTER to exit): '
    );

    if (confirm.trim().toLowerCase() === 'yes') {
      const markRes = await fetch(
        `${apiBaseUrl.replace(/\/$/, '')}/api/bookings/${encodeURIComponent(
          prefill.bookingId
        )}/det-registered`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${staffToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({}),
        }
      );
      if (markRes.ok) {
        console.log('[det-prefill] Marked det_registered=true in TruStay!');
      } else {
        console.warn('[det-prefill] Could not update TruStay:', markRes.status);
      }
    }
  } finally {
    rl.close();
    await browser.close();
  }
}

runAssistedPrefill().catch((err: unknown) => {
  console.error('[det-prefill] Failed:', err);
  process.exit(1);
});
