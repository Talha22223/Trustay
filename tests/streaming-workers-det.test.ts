import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GET as getAdminPipeline } from '@/app/api/admin/pipeline/route';
import { POST as runReminderWorkerApi } from '@/app/api/admin/workers/pre-arrival-reminders/route';
import { POST as createBooking } from '@/app/api/bookings/route';
import { POST as markDetRegisteredApi } from '@/app/api/bookings/[id]/det-registered/route';
import { POST as runOcrEndpoint } from '@/app/api/bookings/[id]/documents/ocr/route';
import { PATCH as patchIntake } from '@/app/api/bookings/[id]/intake/route';
import {
  GET as getKeylessCardApi,
  POST as markKeylessAddedApi,
} from '@/app/api/bookings/[id]/keyless/route';
import { POST as streamMessageApi } from '@/app/api/bookings/[id]/messages/stream/route';
import { GET as listDetBookingsApi } from '@/app/api/det/bookings/route';
import { GET as getDetBookingDetailApi } from '@/app/api/det/bookings/[id]/route';
import { POST as issueStaffSessionApi } from '@/app/api/staff/session/route';
import { setServiceOverrides } from '@/server/container';
import { ERROR_CODES } from '@/server/errors/app-error';
import { resetRateLimiterStore } from '@/server/http/rate-limit';
import { detectHandoffAndEmergency } from '@/server/services/handoff-detector';
import {
  ContractTestEmailTransport,
  ContractTestOcrProvider,
  ContractTestPrivateStorage,
  ContractTestRepository,
  ContractTestWebhookHttpClient,
} from './helpers/contract-fakes';

const TEST_ADMIN_KEY = 'trustay-phase3-admin-secret-2026';
const TEST_MAGIC_SECRET = 'trustay-phase3-hmac-secret-at-least-32-chars';

const VALID_JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);

function parseSseTranscript(raw: string): Array<{ event: string; data: unknown }> {
  const frames: Array<{ event: string; data: unknown }> = [];
  const blocks = raw.split('\n\n').filter((b) => b.trim().length > 0);
  for (const block of blocks) {
    let event = 'message';
    let dataLine = '';
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      if (line.startsWith('data:')) dataLine += line.slice(5).trim();
    }
    if (dataLine) {
      frames.push({ event, data: JSON.parse(dataLine) });
    }
  }
  return frames;
}

describe('Phase 3 Integration: Streaming RAG, Emergency Handoff, Pre-Arrival Worker, Keyless & DET Extension', () => {
  let repo: ContractTestRepository;
  let storage: ContractTestPrivateStorage;
  let webhookClient: ContractTestWebhookHttpClient;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
    process.env.ALLOWED_ORIGINS = 'http://localhost:3000';
    process.env.ADMIN_API_KEY = TEST_ADMIN_KEY;
    process.env.MAGIC_LINK_SECRET = TEST_MAGIC_SECRET;
    process.env.SLACK_OPS_WEBHOOK_URL = 'https://hooks.slack.com/services/T00/B00/TEST';
    process.env.OPS_WHATSAPP_WEBHOOK_URL = 'https://ops-relay.trustay.ae/whatsapp';
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    resetRateLimiterStore();
    repo = new ContractTestRepository();
    storage = new ContractTestPrivateStorage();
    webhookClient = new ContractTestWebhookHttpClient();

    setServiceOverrides({
      repo,
      storage,
      ocrProvider: new ContractTestOcrProvider(),
      emailTransport: new ContractTestEmailTransport(),
      webhookHttpClient: webhookClient,
    });
  });

  afterEach(() => {
    delete process.env.SLACK_OPS_WEBHOOK_URL;
    delete process.env.OPS_WHATSAPP_WEBHOOK_URL;
    setServiceOverrides({
      repo: null,
      storage: null,
      ocrProvider: null,
      emailTransport: null,
      pdfRenderer: null,
      webhookHttpClient: null,
    });
  });

  async function createTestBooking(params: {
    code: string;
    checkInDate?: string;
    checkOutDate?: string;
    numGuests?: number;
    preferredLang?: 'en' | 'ar' | 'fr' | 'hi';
  }) {
    const res = await createBooking(
      new Request('http://localhost:3000/api/bookings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Api-Key': TEST_ADMIN_KEY,
        },
        body: JSON.stringify({
          detUnitCode: 'BUS-PRI-4XHKY',
          reservationCode: params.code,
          source: 'airbnb',
          checkInDate: params.checkInDate ?? '2026-12-22',
          checkOutDate: params.checkOutDate ?? '2026-12-26',
          numGuests: params.numGuests ?? 1,
          guestPhone: '+971501234567',
          preferredLang: params.preferredLang ?? 'en',
        }),
      })
    );
    expect(res.status).toBe(201);
    return (await res.json()) as {
      booking: { id: string; reservationCode: string };
      magicToken: string;
    };
  }

  it('gates unit details in SSE chat before ID registration and streams live Wi-Fi & Keyless ID 1639087100 under 1.5s TTFB once ID is received', async () => {
    const created = await createTestBooking({ code: 'TS-SSE-001' });
    const stayAuth = { 'X-Stay-Token': created.magicToken };

    // 1. Before ID registration: SSE streams Step 1 ID Gate notice without leaking Keyless/apartment details
    const gatedStreamRes = await streamMessageApi(
      new Request(
        `http://localhost:3000/api/bookings/${created.booking.id}/messages/stream`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...stayAuth },
          body: JSON.stringify({
            content: 'How do I set up the Keyless app and troubleshoot Bluetooth?',
            language: 'en',
          }),
        }
      ),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(gatedStreamRes.status).toBe(200);
    const gatedFrames = parseSseTranscript(await gatedStreamRes.text());
    const gatedDone = gatedFrames.find((f) => f.event === 'done')!.data as {
      handoffTriggered: boolean;
      botMessage: { content: string };
    };
    expect(gatedDone.handoffTriggered).toBe(false);
    expect(gatedDone.botMessage.content).not.toContain('1639087100');
    expect(gatedDone.botMessage.content).toContain('Step 1: ID (Registration)');

    // Guest Keyless API endpoint is also gated (403 ID_REGISTRATION_REQUIRED) before ID upload
    const gatedKeylessRes = await getKeylessCardApi(
      new Request(`http://localhost:3000/api/bookings/${created.booking.id}/keyless`, {
        headers: stayAuth,
      }),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(gatedKeylessRes.status).toBe(403);
    expect(
      ((await gatedKeylessRes.json()) as { error: { code: string } }).error.code
    ).toBe(ERROR_CODES.ID_REGISTRATION_REQUIRED);

    // 2. Upload & verify guest Passport via OCR (1/1 guest ID received -> unlocks apartment details immediately)
    const idForm = new FormData();
    idForm.append(
      'file',
      new File([VALID_JPEG_BYTES], 'passport.jpg', { type: 'image/jpeg' })
    );
    const idOcrRes = await runOcrEndpoint(
      new Request(
        `http://localhost:3000/api/bookings/${created.booking.id}/documents/ocr`,
        { method: 'POST', headers: stayAuth, body: idForm }
      ),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(idOcrRes.status).toBe(200);

    // 3. Now SSE streams full Keyless setup (App Store ID 1639087100 + Bluetooth guide) under 1.5s TTFB
    const streamRes = await streamMessageApi(
      new Request(
        `http://localhost:3000/api/bookings/${created.booking.id}/messages/stream`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...stayAuth },
          body: JSON.stringify({
            content: 'How do I set up the Keyless app and troubleshoot Bluetooth?',
            language: 'en',
          }),
        }
      ),
      { params: Promise.resolve({ id: created.booking.id }) }
    );

    expect(streamRes.status).toBe(200);
    expect(streamRes.headers.get('content-type')).toContain('text/event-stream');

    const rawSse = await streamRes.text();
    const frames = parseSseTranscript(rawSse);

    const metaFrame = frames.find((f) => f.event === 'meta');
    const tokenFrames = frames.filter((f) => f.event === 'token');
    const doneFrame = frames.find((f) => f.event === 'done');

    expect(metaFrame).toBeDefined();
    expect(tokenFrames.length).toBeGreaterThan(2);
    expect(doneFrame).toBeDefined();

    const doneData = doneFrame!.data as {
      ttfbMs: number;
      handoffTriggered: boolean;
      botMessage: { content: string };
    };
    expect(doneData.ttfbMs).toBeLessThan(1500);
    expect(doneData.handoffTriggered).toBe(false);
    expect(doneData.botMessage.content).toContain('1639087100');
    expect(doneData.botMessage.content).toContain('Bluetooth');
    expect(webhookClient.requests).toHaveLength(0);
  });

  it('detects lockouts, leaks, injuries, human requests, and low AI confidence; fires Slack + WhatsApp Ops webhooks and marks staff takeover', async () => {
    expect(
      detectHandoffAndEmergency({
        guestMessage: 'Water is leaking heavily from the AC ceiling!',
        ragConfidenceScore: 0.2,
        isLowRagConfidence: true,
      }).reasons
    ).toContain('leak_or_utility');

    expect(
      detectHandoffAndEmergency({
        guestMessage: 'My guest fell and is injured and bleeding, need ambulance',
        ragConfidenceScore: 0.1,
        isLowRagConfidence: true,
      }).reasons
    ).toContain('injury_or_medical');

    const created = await createTestBooking({ code: 'TS-EMERG-001' });
    const stayAuth = { 'X-Stay-Token': created.magicToken };

    // Lockout emergency through streaming endpoint
    const lockoutRes = await streamMessageApi(
      new Request(
        `http://localhost:3000/api/bookings/${created.booking.id}/messages/stream`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...stayAuth },
          body: JSON.stringify({
            content: "Help! I'm locked out in the hallway and the door won't open!",
            language: 'en',
          }),
        }
      ),
      { params: Promise.resolve({ id: created.booking.id }) }
    );

    expect(lockoutRes.status).toBe(200);
    const frames = parseSseTranscript(await lockoutRes.text());
    const handoffFrame = frames.find((f) => f.event === 'handoff');
    expect(handoffFrame).toBeDefined();
    const handoffData = handoffFrame!.data as {
      requiresStaffTakeover: boolean;
      severity: string;
      reasons: string[];
      channelsNotified: string[];
    };
    expect(handoffData.requiresStaffTakeover).toBe(true);
    expect(handoffData.severity).toBe('critical');
    expect(handoffData.reasons).toContain('lockout');
    expect(handoffData.channelsNotified).toEqual(
      expect.arrayContaining(['slack', 'whatsapp_webhook'])
    );

    // Booking marked for staff takeover in DB
    const bookingAfter = await repo.findBookingById(created.booking.id);
    expect(bookingAfter?.needsStaffTakeover).toBe(true);
    expect(bookingAfter?.handoffReason).toContain('lockout');

    // Both Slack Block Kit & WhatsApp Ops webhook payloads fired
    expect(webhookClient.requests).toHaveLength(2);
    const slackCall = webhookClient.requests.find((r) =>
      r.url.includes('hooks.slack.com')
    );
    const waCall = webhookClient.requests.find((r) =>
      r.url.includes('ops-relay.trustay.ae')
    );
    expect(slackCall?.body.blocks).toBeDefined();
    expect(String(slackCall?.body.text)).toContain('TS-EMERG-001');
    expect(String(waCall?.body.message)).toContain('2215 Damac Maison Prive B');

    // Low AI confidence query also triggers handoff & Ops Alert
    const lowConfBooking = await createTestBooking({ code: 'TS-LOWCONF-001' });
    const lowConfRes = await streamMessageApi(
      new Request(
        `http://localhost:3000/api/bookings/${lowConfBooking.booking.id}/messages/stream`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Stay-Token': lowConfBooking.magicToken,
          },
          body: JSON.stringify({
            content: 'Can you organize a custom submarine charter to Antarctica?',
            language: 'en',
          }),
        }
      ),
      { params: Promise.resolve({ id: lowConfBooking.booking.id }) }
    );
    const lowConfFrames = parseSseTranscript(await lowConfRes.text());
    const lowHandoff = lowConfFrames.find((f) => f.event === 'handoff');
    expect(lowHandoff).toBeDefined();
    expect((lowHandoff!.data as { reasons: string[] }).reasons).toContain(
      'low_ai_confidence'
    );
  });

  it('runs idempotent T-48h and T-24h pre-arrival reminder sweeps only for incomplete bookings', async () => {
    // Check-in 2026-12-22 15:00+04:00 (11:00Z)
    // Booking A: pending_info arriving in 36h -> triggers t_48h
    const b48 = await createTestBooking({
      code: 'TS-REM-48H',
      checkInDate: '2026-12-22',
      checkOutDate: '2026-12-25',
      preferredLang: 'ar',
    });

    // Booking B: pending_info arriving in 12h -> triggers t_24h
    const b24 = await createTestBooking({
      code: 'TS-REM-24H',
      checkInDate: '2026-12-21',
      checkOutDate: '2026-12-24',
      preferredLang: 'en',
    });

    // Booking C: already ready_for_reception arriving in 12h -> MUST be skipped
    const bReady = await createTestBooking({
      code: 'TS-REM-READY',
      checkInDate: '2026-12-21',
      checkOutDate: '2026-12-24',
    });
    await repo.updateBookingStatus(bReady.booking.id, 'ready_for_reception');

    // Reference time: 2026-12-20T23:00:00Z -> 36h before Dec 22 11:00Z, 12h before Dec 21 11:00Z
    const nowIso = '2026-12-20T23:00:00.000Z';

    const firstSweep = await runReminderWorkerApi(
      new Request('http://localhost:3000/api/admin/workers/pre-arrival-reminders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Api-Key': TEST_ADMIN_KEY,
        },
        body: JSON.stringify({ dryRun: false, nowIso }),
      })
    );
    expect(firstSweep.status).toBe(200);
    const firstJson = (await firstSweep.json()) as {
      report: {
        sentCount: number;
        items: Array<{ reservationCode: string; reminderType: string; status: string }>;
      };
    };
    expect(firstJson.report.sentCount).toBe(2);
    expect(firstJson.report.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          reservationCode: 'TS-REM-48H',
          reminderType: 't_48h',
          status: 'sent',
        }),
        expect.objectContaining({
          reservationCode: 'TS-REM-24H',
          reminderType: 't_24h',
          status: 'sent',
        }),
      ])
    );
    expect(
      firstJson.report.items.find((i) => i.reservationCode === 'TS-REM-READY')
    ).toBeUndefined();

    // Arabic reminder message persisted in guest chat thread for b48 without leaking unit name before ID upload
    const b48Msgs = await repo.listMessagesByBookingId(b48.booking.id);
    expect(b48Msgs).toHaveLength(1);
    expect(b48Msgs[0]!.content).toContain('تذكير ودي قبل الوصول');
    expect(b48Msgs[0]!.content).not.toContain('2215 Damac Maison Prive B');

    // Second identical sweep MUST be idempotent (0 new sends, 2 skipped)
    const secondSweep = await runReminderWorkerApi(
      new Request('http://localhost:3000/api/admin/workers/pre-arrival-reminders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Api-Key': TEST_ADMIN_KEY,
        },
        body: JSON.stringify({ dryRun: false, nowIso }),
      })
    );
    const secondJson = (await secondSweep.json()) as {
      report: { sentCount: number; skippedAlreadySentCount: number };
    };
    expect(secondJson.report.sentCount).toBe(0);
    expect(secondJson.report.skippedAlreadySentCount).toBe(2);
    expect((await repo.listMessagesByBookingId(b24.booking.id)).length).toBe(1);
  });

  it('provides Keyless 1-click Ops Card, updates keyless_added=true, pings guest, and powers DET Extension short-lived staff auth', async () => {
    const created = await createTestBooking({
      code: 'TS-DET-KEY01',
      numGuests: 1,
      preferredLang: 'en',
    });
    const stayAuth = { 'X-Stay-Token': created.magicToken };
    const adminAuth = { 'X-Admin-Api-Key': TEST_ADMIN_KEY };

    // Complete intake + verified OCR guest -> ready_for_reception (fires Keyless Ops Alert Card too)
    await patchIntake(
      new Request(`http://localhost:3000/api/bookings/${created.booking.id}/intake`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({
          estimatedArrivalTime: '15:00',
          parkingRequired: false,
          guestEmail: 'ahmed.keyless@example.com',
        }),
      }),
      { params: Promise.resolve({ id: created.booking.id }) }
    );

    const form = new FormData();
    form.append(
      'file',
      new File([VALID_JPEG_BYTES], 'passport.jpg', { type: 'image/jpeg' })
    );
    const ocrRes = await runOcrEndpoint(
      new Request(
        `http://localhost:3000/api/bookings/${created.booking.id}/documents/ocr`,
        { method: 'POST', headers: stayAuth, body: form }
      ),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(ocrRes.status).toBe(200);

    // 1. Keyless 1-Click Ops Card
    const cardRes = await getKeylessCardApi(
      new Request(`http://localhost:3000/api/bookings/${created.booking.id}/keyless`, {
        headers: adminAuth,
      }),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(cardRes.status).toBe(200);
    const cardJson = (await cardRes.json()) as {
      keylessCard: {
        iosAppStoreId: string;
        copyFields: { guestEmail: string; unit: string; dates: string };
      };
    };
    expect(cardJson.keylessCard.iosAppStoreId).toBe('1639087100');
    expect(cardJson.keylessCard.copyFields.guestEmail).toBe('ahmed.keyless@example.com');
    expect(cardJson.keylessCard.copyFields.unit).toContain('BUS-PRI-4XHKY');

    // 2. Staff clicks "Mark Added to Keyless" -> updates bookings.keyless_added=true + sends guest confirmation
    const markKeylessRes = await markKeylessAddedApi(
      new Request(`http://localhost:3000/api/bookings/${created.booking.id}/keyless`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...adminAuth },
        body: JSON.stringify({ addedBy: 'ops@trustay.ae', sendGuestNotification: true }),
      }),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(markKeylessRes.status).toBe(200);
    const markKeylessJson = (await markKeylessRes.json()) as {
      booking: { keylessAdded: boolean };
      confirmationMessage: { content: string };
      whatsappDelivered: boolean;
    };
    expect(markKeylessJson.booking.keylessAdded).toBe(true);
    expect(markKeylessJson.confirmationMessage.content).toContain('1639087100');
    expect(markKeylessJson.confirmationMessage.content).toContain(
      'ahmed.keyless@example.com'
    );
    expect(markKeylessJson.whatsappDelivered).toBe(true);

    // 3. Operations Pipeline endpoint returns booking & alerts
    const pipelineRes = await getAdminPipeline(
      new Request('http://localhost:3000/api/admin/pipeline', { headers: adminAuth })
    );
    expect(pipelineRes.status).toBe(200);
    const pipelineJson = (await pipelineRes.json()) as {
      pipeline: Array<{ booking: { reservationCode: string } }>;
      alerts: unknown[];
    };
    expect(pipelineJson.pipeline.length).toBeGreaterThanOrEqual(1);
    expect(pipelineJson.alerts.length).toBeGreaterThanOrEqual(1);

    // 4. Short-Lived Staff Session Token for DET Chrome Extension
    const unauthDet = await listDetBookingsApi(
      new Request('http://localhost:3000/api/det/bookings')
    );
    expect(unauthDet.status).toBe(401);
    expect(((await unauthDet.json()) as { error: { code: string } }).error.code).toBe(
      ERROR_CODES.INVALID_STAFF_TOKEN
    );

    const sessionRes = await issueStaffSessionApi(
      new Request('http://localhost:3000/api/staff/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...adminAuth },
        body: JSON.stringify({
          staffEmail: 'det-ops@trustay.ae',
          scope: 'det_prefill',
          ttlSeconds: 900,
        }),
      })
    );
    expect(sessionRes.status).toBe(201);
    const sessionJson = (await sessionRes.json()) as {
      session: { token: string; expiresInSeconds: number };
    };
    expect(sessionJson.session.expiresInSeconds).toBe(900);

    const staffBearer = {
      Authorization: `Bearer ${sessionJson.session.token}`,
      Origin: 'chrome-extension://abcdefghijklmnopabcdefghijklmnop',
    };

    const detListRes = await listDetBookingsApi(
      new Request('http://localhost:3000/api/det/bookings', { headers: staffBearer })
    );
    expect(detListRes.status).toBe(200);
    expect(detListRes.headers.get('access-control-allow-origin')).toBe(
      'chrome-extension://abcdefghijklmnopabcdefghijklmnop'
    );
    const detListJson = (await detListRes.json()) as {
      bookings: Array<{
        bookingId: string;
        detUnitCode: string;
        guests: Array<{ fullName: string; documentNumber: string; nationality: string }>;
      }>;
    };
    expect(detListJson.bookings).toHaveLength(1);
    expect(detListJson.bookings[0]!.detUnitCode).toBe('BUS-PRI-4XHKY');
    expect(detListJson.bookings[0]!.guests[0]!.fullName).toBe('Ahmed Zaki Alawi');
    expect(detListJson.bookings[0]!.guests[0]!.documentNumber).toBe('A12345678');

    const detDetailRes = await getDetBookingDetailApi(
      new Request(`http://localhost:3000/api/det/bookings/${created.booking.id}`, {
        headers: staffBearer,
      }),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(detDetailRes.status).toBe(200);

    // 5. Mark DET registered via staff Bearer token after human clicks Save
    const markDetRes = await markDetRegisteredApi(
      new Request(
        `http://localhost:3000/api/bookings/${created.booking.id}/det-registered`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...staffBearer },
          body: JSON.stringify({}),
        }
      ),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(markDetRes.status).toBe(200);
    const markDetJson = (await markDetRes.json()) as {
      booking: { detRegistered: boolean };
    };
    expect(markDetJson.booking.detRegistered).toBe(true);
  });

  it('ships a valid, loadable Manifest V3 Chrome Extension strictly scoped to hh.det.gov.ae/Client/Checkin/AddCheckin', () => {
    const extDir = path.resolve(process.cwd(), 'extensions', 'trustay-det-prefill');
    const manifestPath = path.join(extDir, 'manifest.json');
    expect(fs.existsSync(manifestPath)).toBe(true);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      manifest_version: number;
      background: { service_worker: string };
      action: { default_popup: string; default_icon: Record<string, string> };
      content_scripts: Array<{ matches: string[]; js: string[] }>;
    };

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.content_scripts[0]!.matches).toEqual([
      'https://hh.det.gov.ae/Client/Checkin/AddCheckin*',
    ]);
    expect(fs.existsSync(path.join(extDir, manifest.background.service_worker))).toBe(
      true
    );
    expect(fs.existsSync(path.join(extDir, manifest.action.default_popup))).toBe(true);

    for (const iconRel of Object.values(manifest.action.default_icon)) {
      const iconBuf = fs.readFileSync(path.join(extDir, iconRel));
      // Verify PNG magic signature 89 50 4E 47
      expect(iconBuf[0]).toBe(0x89);
      expect(iconBuf[1]).toBe(0x50);
      expect(iconBuf[2]).toBe(0x4e);
      expect(iconBuf[3]).toBe(0x47);
    }

    const contentScript = fs.readFileSync(path.join(extDir, 'content.js'), 'utf8');
    expect(contentScript).toContain('TRUSTAY_DET_PREFILL');
    expect(contentScript).not.toContain('.submit(');
  });
});
