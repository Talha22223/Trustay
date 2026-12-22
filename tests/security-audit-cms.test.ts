import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GET as getAdminPipeline } from '@/app/api/admin/pipeline/route';
import { POST as runRetentionPurge } from '@/app/api/admin/retention/purge/route';
import { PATCH as patchAdminSettings } from '@/app/api/admin/settings/route';
import { GET as getAdminUnits } from '@/app/api/admin/units/route';
import { PATCH as patchAdminUnit } from '@/app/api/admin/units/[unitId]/route';
import { POST as createBooking } from '@/app/api/bookings/route';
import { POST as runOcrEndpoint } from '@/app/api/bookings/[id]/documents/ocr/route';
import { POST as registerGuest } from '@/app/api/bookings/[id]/guests/route';
import { PATCH as verifyGuestApi } from '@/app/api/bookings/[id]/guests/[guestId]/route';
import { PATCH as patchIntake } from '@/app/api/bookings/[id]/intake/route';
import { POST as markKeylessApi } from '@/app/api/bookings/[id]/keyless/route';
import { PATCH as patchLanguage } from '@/app/api/bookings/[id]/language/route';
import { POST as postMessage } from '@/app/api/bookings/[id]/messages/route';
import { GET as getHealth } from '@/app/api/health/route';
import { POST as resolveQrPost } from '@/app/api/qr/resolve/route';
import { POST as issueStaffSession } from '@/app/api/staff/session/route';
import { POST as inboundWebhook } from '@/app/api/webhooks/inbound/route';
import { setServiceOverrides } from '@/server/container';
import { ERROR_CODES } from '@/server/errors/app-error';
import { resetRateLimiterStore } from '@/server/http/rate-limit';
import { redactPiiFromString, sanitizeForLog } from '@/server/logging/safe-logger';
import { signTruStayWebhookPayload } from '@/server/security/csrf-webhook';
import {
  ContractTestEmailTransport,
  ContractTestOcrProvider,
  ContractTestPrivateStorage,
  ContractTestRepository,
  ContractTestWebhookHttpClient,
} from './helpers/contract-fakes';

const TEST_ADMIN_KEY = 'trustay-sec-audit-admin-key-2026';
const TEST_MAGIC_SECRET = 'trustay-sec-audit-hmac-secret-at-least-32-chars';
const TEST_WEBHOOK_SECRET = 'trustay-inbound-webhook-hmac-secret-2026';

const VALID_JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

describe('Phase 4 Security Audit, RBAC, CSRF, HMAC Webhooks, OCR Rate Limit & Admin CMS', () => {
  let repo: ContractTestRepository;
  let storage: ContractTestPrivateStorage;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
    process.env.ALLOWED_ORIGINS = 'http://localhost:3000';
    process.env.ADMIN_API_KEY = TEST_ADMIN_KEY;
    process.env.MAGIC_LINK_SECRET = TEST_MAGIC_SECRET;
    process.env.WEBHOOK_SIGNING_SECRET = TEST_WEBHOOK_SECRET;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    resetRateLimiterStore();
    repo = new ContractTestRepository();
    storage = new ContractTestPrivateStorage();

    setServiceOverrides({
      repo,
      storage,
      ocrProvider: new ContractTestOcrProvider(),
      emailTransport: new ContractTestEmailTransport(),
      webhookHttpClient: new ContractTestWebhookHttpClient(),
    });
  });

  afterEach(() => {
    delete process.env.WEBHOOK_SIGNING_SECRET;
    setServiceOverrides({
      repo: null,
      storage: null,
      ocrProvider: null,
      emailTransport: null,
      pdfRenderer: null,
      webhookHttpClient: null,
    });
  });

  it('enforces RBAC separation between det_operator, ops_staff, and super_admin', async () => {
    const adminAuth = { 'X-Admin-Api-Key': TEST_ADMIN_KEY };

    // Issue det_operator (det_prefill) and ops_staff (ops_admin) tokens
    const detSessRes = await issueStaffSession(
      new Request('http://localhost:3000/api/staff/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...adminAuth },
        body: JSON.stringify({ staffEmail: 'det@trustay.ae', scope: 'det_prefill' }),
      })
    );
    const detToken = ((await detSessRes.json()) as { session: { token: string } })
      .session.token;

    const opsSessRes = await issueStaffSession(
      new Request('http://localhost:3000/api/staff/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...adminAuth },
        body: JSON.stringify({ staffEmail: 'ops@trustay.ae', scope: 'ops_admin' }),
      })
    );
    const opsToken = ((await opsSessRes.json()) as { session: { token: string } })
      .session.token;

    // det_operator CANNOT read admin pipeline, update CMS, or update admin settings (403 FORBIDDEN)
    const detPipelineRes = await getAdminPipeline(
      new Request('http://localhost:3000/api/admin/pipeline', {
        headers: { Authorization: `Bearer ${detToken}` },
      })
    );
    expect(detPipelineRes.status).toBe(403);
    expect(((await detPipelineRes.json()) as { error: { code: string } }).error.code).toBe(
      ERROR_CODES.FORBIDDEN
    );

    // ops_staff CAN read pipeline and units CMS, CANNOT modify admin_settings or trigger retention purge
    const opsPipelineRes = await getAdminPipeline(
      new Request('http://localhost:3000/api/admin/pipeline', {
        headers: { Authorization: `Bearer ${opsToken}` },
      })
    );
    expect(opsPipelineRes.status).toBe(200);

    const opsUnitsRes = await getAdminUnits(
      new Request('http://localhost:3000/api/admin/units', {
        headers: { Authorization: `Bearer ${opsToken}` },
      })
    );
    expect(opsUnitsRes.status).toBe(200);

    const opsSettingsRes = await patchAdminSettings(
      new Request('http://localhost:3000/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${opsToken}`,
        },
        body: JSON.stringify({ retentionDays: 30 }),
      })
    );
    expect(opsSettingsRes.status).toBe(403);

    const opsPurgeRes = await runRetentionPurge(
      new Request('http://localhost:3000/api/admin/retention/purge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${opsToken}`,
        },
        body: JSON.stringify({ dryRun: true }),
      })
    );
    expect(opsPurgeRes.status).toBe(403);
  });

  it('enforces CSRF protection on cookie-authenticated mutations', async () => {
    const createRes = await createBooking(
      new Request('http://localhost:3000/api/bookings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Api-Key': TEST_ADMIN_KEY,
        },
        body: JSON.stringify({
          detUnitCode: 'BUS-PRI-4XHKY',
          reservationCode: 'TS-CSRF-001',
          source: 'direct',
          checkInDate: '2026-12-22',
          checkOutDate: '2026-12-25',
          numGuests: 1,
          guestPhone: '+971501234567',
        }),
      })
    );
    const { booking } = (await createRes.json()) as { booking: { id: string } };

    // Obtain HttpOnly stay session cookie via phone resolve
    const resolveRes = await resolveQrPost(
      new Request('http://localhost:3000/api/qr/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reservationCode: 'TS-CSRF-001',
          phone: '+971501234567',
        }),
      })
    );
    const rawCookie = (resolveRes.headers.get('set-cookie') ?? '').split(';')[0]!;

    // Cross-site cookie mutation -> blocked (403 CSRF_VALIDATION_FAILED)
    const crossSiteRes = await patchLanguage(
      new Request(`http://localhost:3000/api/bookings/${booking.id}/language`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: rawCookie,
          'Sec-Fetch-Site': 'cross-site',
        },
        body: JSON.stringify({ preferredLang: 'ar' }),
      }),
      { params: Promise.resolve({ id: booking.id }) }
    );
    expect(crossSiteRes.status).toBe(403);
    expect(((await crossSiteRes.json()) as { error: { code: string } }).error.code).toBe(
      ERROR_CODES.CSRF_VALIDATION_FAILED
    );

    // Same-origin cookie mutation -> permitted (200 OK)
    const sameOriginRes = await patchLanguage(
      new Request(`http://localhost:3000/api/bookings/${booking.id}/language`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: rawCookie,
          Origin: 'http://localhost:3000',
          'Sec-Fetch-Site': 'same-origin',
        },
        body: JSON.stringify({ preferredLang: 'ar' }),
      }),
      { params: Promise.resolve({ id: booking.id }) }
    );
    expect(sameOriginRes.status).toBe(200);
  });

  it('verifies HMAC-SHA256 inbound webhook signatures and rejects tampered/stale payloads', async () => {
    const bodyStr = JSON.stringify({ event: 'booking.ping' });
    const nowSec = Math.floor(Date.now() / 1000);
    const validSig = signTruStayWebhookPayload(bodyStr, nowSec, TEST_WEBHOOK_SECRET);

    // Missing signature -> 401
    const missingRes = await inboundWebhook(
      new Request('http://localhost:3000/api/webhooks/inbound', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: bodyStr,
      })
    );
    expect(missingRes.status).toBe(401);

    // Tampered signature -> 401
    const badSigRes = await inboundWebhook(
      new Request('http://localhost:3000/api/webhooks/inbound', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-TruStay-Timestamp': String(nowSec),
          'X-TruStay-Signature': `${validSig.slice(0, -4)}dead`,
        },
        body: bodyStr,
      })
    );
    expect(badSigRes.status).toBe(401);

    // Stale replay (> 5 min old) -> 401
    const staleTs = nowSec - 600;
    const staleSig = signTruStayWebhookPayload(bodyStr, staleTs, TEST_WEBHOOK_SECRET);
    const staleRes = await inboundWebhook(
      new Request('http://localhost:3000/api/webhooks/inbound', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-TruStay-Timestamp': String(staleTs),
          'X-TruStay-Signature': staleSig,
        },
        body: bodyStr,
      })
    );
    expect(staleRes.status).toBe(401);

    // Valid signature -> 200 OK
    const okRes = await inboundWebhook(
      new Request('http://localhost:3000/api/webhooks/inbound', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-TruStay-Timestamp': String(nowSec),
          'X-TruStay-Signature': validSig,
        },
        body: bodyStr,
      })
    );
    expect(okRes.status).toBe(200);
  });

  it('enforces dedicated 10 req/min rate limit on OCR endpoint', async () => {
    const createRes = await createBooking(
      new Request('http://localhost:3000/api/bookings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Api-Key': TEST_ADMIN_KEY,
        },
        body: JSON.stringify({
          detUnitCode: 'BUS-PRI-4XHKY',
          reservationCode: 'TS-OCR-RL01',
          source: 'direct',
          checkInDate: '2026-12-22',
          checkOutDate: '2026-12-25',
          numGuests: 1,
          guestPhone: '+971501234567',
        }),
      })
    );
    const { booking, magicToken } = (await createRes.json()) as {
      booking: { id: string };
      magicToken: string;
    };

    let got429 = false;
    for (let i = 0; i < 12; i += 1) {
      const form = new FormData();
      form.append(
        'file',
        new File([VALID_JPEG_BYTES], `id-${i}.jpg`, { type: 'image/jpeg' })
      );
      form.append('autoRegister', 'false');
      const res = await runOcrEndpoint(
        new Request(`http://localhost:3000/api/bookings/${booking.id}/documents/ocr`, {
          method: 'POST',
          headers: {
            'X-Stay-Token': magicToken,
            'X-Forwarded-For': '203.0.113.55',
          },
          body: form,
        }),
        { params: Promise.resolve({ id: booking.id }) }
      );
      if (res.status === 429) {
        got429 = true;
        expect(res.headers.get('x-ratelimit-limit')).toBe('10');
        break;
      }
    }
    expect(got429).toBe(true);
  });

  it('guarantees zero raw console calls in src/ and redacts all PII & signed URL tokens in logs', () => {
    const srcDir = path.resolve(process.cwd(), 'src');
    const files = collectTsFiles(srcDir);
    const offendingFiles: string[] = [];

    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      if (/\bconsole\.(log|warn|error|info|debug)\s*\(/.test(text)) {
        offendingFiles.push(path.relative(srcDir, file));
      }
    }
    expect(offendingFiles).toEqual([]);

    const redactedStr = redactPiiFromString(
      'Failed for ahmed@example.com phone +971 50 123 4567 EID 784-1990-1234567-1 url https://s3.internal/doc?token=secret123&X-Amz-Signature=abcdef'
    );
    expect(redactedStr).not.toContain('ahmed@example.com');
    expect(redactedStr).not.toContain('123 4567');
    expect(redactedStr).not.toContain('784-1990-1234567-1');
    expect(redactedStr).not.toContain('secret123');
    expect(redactedStr).not.toContain('abcdef');

    const redactedObj = sanitizeForLog({
      bookingId: 'b-1',
      guestEmail: 'ahmed@example.com',
      documentNumber: 'A12345678',
      signedUrl: 'https://private/doc?token=xyz',
    }) as Record<string, unknown>;
    expect(redactedObj.bookingId).toBe('b-1');
    expect(redactedObj.guestEmail).toBe('[REDACTED]');
    expect(redactedObj.documentNumber).toBe('[REDACTED]');
    expect(redactedObj.signedUrl).toBe('[REDACTED]');
  });

  it('supports staff side-by-side guest OCR verification and live Property/RAG CMS updates', async () => {
    const adminAuth = { 'X-Admin-Api-Key': TEST_ADMIN_KEY };
    const createRes = await createBooking(
      new Request('http://localhost:3000/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...adminAuth },
        body: JSON.stringify({
          detUnitCode: 'BUS-PRI-4XHKY',
          reservationCode: 'TS-CMS-001',
          source: 'direct',
          checkInDate: '2026-12-22',
          checkOutDate: '2026-12-25',
          numGuests: 1,
          guestPhone: '+971501234567',
        }),
      })
    );
    const { booking, magicToken } = (await createRes.json()) as {
      booking: { id: string };
      magicToken: string;
    };

    // Update live Property/RAG CMS Wi-Fi password
    const unitId = '11111111-1111-4111-8111-111111111111';
    const cmsRes = await patchAdminUnit(
      new Request(`http://localhost:3000/api/admin/units/${unitId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...adminAuth },
        body: JSON.stringify({
          wifiPassword: 'NewLiveCmsPassword2026!',
        }),
      }),
      { params: Promise.resolve({ unitId }) }
    );
    expect(cmsRes.status).toBe(200);

    // Before guest ID registration, AI Concierge withholds the updated CMS Wi-Fi password
    const gatedChatRes = await postMessage(
      new Request(`http://localhost:3000/api/bookings/${booking.id}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Stay-Token': magicToken,
        },
        body: JSON.stringify({ content: 'What is the Wi-Fi password?' }),
      }),
      { params: Promise.resolve({ id: booking.id }) }
    );
    const gatedChatJson = (await gatedChatRes.json()) as {
      botMessage: { content: string };
    };
    expect(gatedChatJson.botMessage.content).not.toContain('NewLiveCmsPassword2026!');
    expect(gatedChatJson.botMessage.content).toContain('Step 1: ID (Registration)');

    // Side-by-side staff OCR edit & verification
    await patchIntake(
      new Request(`http://localhost:3000/api/bookings/${booking.id}/intake`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Stay-Token': magicToken,
        },
        body: JSON.stringify({
          estimatedArrivalTime: '15:00',
          parkingRequired: false,
          guestEmail: 'verify.guest@example.com',
        }),
      }),
      { params: Promise.resolve({ id: booking.id }) }
    );

    const uploaded = await storage.uploadDocument({
      bookingId: booking.id,
      category: 'guest-id',
      originalFileName: 'id.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from(VALID_JPEG_BYTES),
    });

    const gRes = await registerGuest(
      new Request(`http://localhost:3000/api/bookings/${booking.id}/guests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Stay-Token': magicToken,
        },
        body: JSON.stringify({
          fullName: 'Ahmd Zaki',
          documentType: 'passport',
          documentNumber: 'A12345678',
          nationality: 'UAE',
          dateOfBirth: '1990-05-14',
          expiryDate: '2030-05-14',
          documentStoragePath: uploaded.storagePath,
          documentMimeType: 'image/jpeg',
          ocrConfidence: 0.81,
          ocrStatus: 'needs_reupload',
        }),
      }),
      { params: Promise.resolve({ id: booking.id }) }
    );
    expect(gRes.status).toBe(201);
    const gJson = (await gRes.json()) as {
      guest: { id: string };
      booking: { status: string };
    };
    // Low confidence keeps booking in partial_info until staff verifies
    expect(gJson.booking.status).toBe('partial_info');

    // Staff corrects typo & marks verifiedByStaff=true -> booking advances to ready_for_reception!
    const verifyRes = await verifyGuestApi(
      new Request(
        `http://localhost:3000/api/bookings/${booking.id}/guests/${gJson.guest.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...adminAuth },
          body: JSON.stringify({
            fullName: 'Ahmed Zaki Alawi',
            verifiedByStaff: true,
          }),
        }
      ),
      { params: Promise.resolve({ id: booking.id, guestId: gJson.guest.id }) }
    );
    expect(verifyRes.status).toBe(200);
    const verifyJson = (await verifyRes.json()) as {
      guest: { fullName: string; verifiedByStaff: boolean };
      booking: { status: string };
    };
    expect(verifyJson.guest.fullName).toBe('Ahmed Zaki Alawi');
    expect(verifyJson.guest.verifiedByStaff).toBe(true);
    expect(verifyJson.booking.status).toBe('ready_for_reception');

    // Once guest ID is verified, Live RAG Concierge immediately reflects the updated CMS Wi-Fi password
    const chatRes = await postMessage(
      new Request(`http://localhost:3000/api/bookings/${booking.id}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Stay-Token': magicToken,
        },
        body: JSON.stringify({ content: 'What is the Wi-Fi password?' }),
      }),
      { params: Promise.resolve({ id: booking.id }) }
    );
    const chatJson = (await chatRes.json()) as { botMessage: { content: string } };
    expect(chatJson.botMessage.content).toContain('NewLiveCmsPassword2026!');

    // Keyless mark-added + health telemetry check
    const keylessRes = await markKeylessApi(
      new Request(`http://localhost:3000/api/bookings/${booking.id}/keyless`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...adminAuth },
        body: JSON.stringify({ addedBy: 'qa@trustay.ae' }),
      }),
      { params: Promise.resolve({ id: booking.id }) }
    );
    expect(keylessRes.status).toBe(200);

    const healthRes = await getHealth(new Request('http://localhost:3000/api/health'));
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as {
      status: string;
      dbLatencyMs: number;
      requestId: string;
      storageProvider: string;
    };
    expect(healthJson.status).toBe('ok');
    expect(typeof healthJson.dbLatencyMs).toBe('number');
    expect(healthJson.requestId).toMatch(/^req_/);
  });
});
