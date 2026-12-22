import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { POST as runRetentionPurge } from '@/app/api/admin/retention/purge/route';
import { PATCH as patchAdminSettings } from '@/app/api/admin/settings/route';
import { POST as createBooking } from '@/app/api/bookings/route';
import { POST as uploadDocument } from '@/app/api/bookings/[id]/documents/route';
import { GET as getDocumentSignedUrl } from '@/app/api/bookings/[id]/documents/[guestId]/signed-url/route';
import { POST as runOcrEndpoint } from '@/app/api/bookings/[id]/documents/ocr/route';
import { PATCH as patchIntake } from '@/app/api/bookings/[id]/intake/route';
import {
  GET as listPdfs,
  POST as generatePdf,
} from '@/app/api/bookings/[id]/pdfs/route';
import { GET as getPdfSignedUrl } from '@/app/api/bookings/[id]/pdfs/[pdfId]/signed-url/route';
import {
  GET as getReceptionEmail,
  POST as postReceptionEmail,
} from '@/app/api/bookings/[id]/reception-email/route';
import { setServiceOverrides } from '@/server/container';
import { ERROR_CODES } from '@/server/errors/app-error';
import { resetRateLimiterStore } from '@/server/http/rate-limit';
import {
  buildTruStayPdfHtml,
  computeFinancialBreakdown,
  PuppeteerPdfRenderer,
  resolveChromiumExecutablePath,
} from '@/server/services/pdf-service';
import { assertShortLivedSignedUrl } from '@/server/storage/private-id-storage';
import {
  buildSeededPriveUnit,
  ContractTestEmailTransport,
  ContractTestOcrProvider,
  ContractTestPrivateStorage,
  ContractTestRepository,
} from './helpers/contract-fakes';

const TEST_ADMIN_KEY = 'trustay-phase2-admin-secret-2026';
const TEST_MAGIC_SECRET = 'trustay-phase2-hmac-secret-at-least-32-chars';

const VALID_JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const VALID_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

describe('Phase 2 Integration: OCR Gate, Idempotent Reception Emailer, Puppeteer PDFs & Retention Purge', () => {
  let repo: ContractTestRepository;
  let storage: ContractTestPrivateStorage;
  let ocrProvider: ContractTestOcrProvider;
  let emailTransport: ContractTestEmailTransport;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
    process.env.ALLOWED_ORIGINS = 'http://localhost:3000';
    process.env.ADMIN_API_KEY = TEST_ADMIN_KEY;
    process.env.MAGIC_LINK_SECRET = TEST_MAGIC_SECRET;
    process.env.SUPABASE_PRIVATE_ID_BUCKET = 'id-documents';
    process.env.STORAGE_PROVIDER = 'supabase';

    resetRateLimiterStore();
    repo = new ContractTestRepository();
    storage = new ContractTestPrivateStorage();
    ocrProvider = new ContractTestOcrProvider();
    emailTransport = new ContractTestEmailTransport();

    setServiceOverrides({
      repo,
      storage,
      ocrProvider,
      emailTransport,
      pdfRenderer: new PuppeteerPdfRenderer(),
    });
  });

  afterEach(() => {
    setServiceOverrides({
      repo: null,
      storage: null,
      ocrProvider: null,
      emailTransport: null,
      pdfRenderer: null,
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
          source: 'direct',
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

  it('rejects low-confidence (< 0.85), glare/blur, expired, and guest-count mismatch OCR scans with localized re-upload guidance', async () => {
    const created = await createTestBooking({
      code: 'TS-OCR-AR01',
      numGuests: 2,
      preferredLang: 'ar',
    });
    const stayAuth = { 'X-Stay-Token': created.magicToken };

    // Case A: confidence_score = 0.71 + glare + blur -> 422 with Arabic RTL guidance
    ocrProvider.nextOutput = {
      provider: 'gemini',
      confidenceScore: 0.71,
      qualityFlags: ['glare', 'blur'],
      detectedDocumentCount: 1,
      payload: {
        full_name: 'Ahmed Zaki Alawi',
        first_name: 'Ahmed',
        last_name: 'Zaki Alawi',
        document_type: 'passport',
        document_number: 'A12345678',
        nationality: 'UAE',
        date_of_birth: '1990-05-14',
        expiry_date: '2030-05-14',
        confidence_score: 0.71,
      },
    };

    const formLowConf = new FormData();
    formLowConf.append(
      'file',
      new File([VALID_JPEG_BYTES], 'blurry-passport.jpg', { type: 'image/jpeg' })
    );

    const lowConfRes = await runOcrEndpoint(
      new Request(
        `http://localhost:3000/api/bookings/${created.booking.id}/documents/ocr`,
        {
          method: 'POST',
          headers: stayAuth,
          body: formLowConf,
        }
      ),
      { params: Promise.resolve({ id: created.booking.id }) }
    );

    expect(lowConfRes.status).toBe(422);
    const lowConfJson = (await lowConfRes.json()) as {
      error: { code: string; message: string };
      accepted: boolean;
      status: string;
      flags: string[];
      reuploadGuidance: string;
      document: { privateUri: string; signedUrlExpiresInSeconds: number };
    };
    expect(lowConfJson.error.code).toBe(ERROR_CODES.OCR_VALIDATION_FAILED);
    expect(lowConfJson.accepted).toBe(false);
    expect(lowConfJson.status).toBe('needs_reupload');
    expect(lowConfJson.flags).toEqual(
      expect.arrayContaining(['low_confidence', 'glare', 'blur'])
    );
    // Verify Arabic guidance returned matching guest's active language
    expect(lowConfJson.reuploadGuidance).toContain('85٪');
    expect(lowConfJson.reuploadGuidance).toContain('وهج');
    expect(lowConfJson.document.privateUri).toMatch(/^private:\/\/id-documents\//);
    expect(lowConfJson.document.signedUrlExpiresInSeconds).toBeLessThanOrEqual(900);

    // Case B: expired passport + guest-count mismatch in French
    ocrProvider.nextOutput = {
      provider: 'textract',
      confidenceScore: 0.96,
      qualityFlags: [],
      detectedDocumentCount: 1,
      payload: {
        full_name: 'Claire Laurent',
        first_name: 'Claire',
        last_name: 'Laurent',
        document_type: 'passport',
        document_number: 'FR9988776',
        nationality: 'France',
        date_of_birth: '1988-03-10',
        expiry_date: '2026-12-20', // expires before check-out 2026-12-26
        confidence_score: 0.96,
      },
    };

    const formExpired = new FormData();
    formExpired.append(
      'file',
      new File([VALID_PNG_BYTES], 'expired-passport.png', { type: 'image/png' })
    );
    formExpired.append('language', 'fr');
    formExpired.append('expectedGuestCount', '4'); // mismatch with booking numGuests=2

    const expiredRes = await runOcrEndpoint(
      new Request(
        `http://localhost:3000/api/bookings/${created.booking.id}/documents/ocr`,
        {
          method: 'POST',
          headers: stayAuth,
          body: formExpired,
        }
      ),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(expiredRes.status).toBe(422);
    const expiredJson = (await expiredRes.json()) as {
      flags: string[];
      reuploadGuidance: string;
    };
    expect(expiredJson.flags).toEqual(
      expect.arrayContaining(['document_expired', 'guest_count_mismatch'])
    );
    expect(expiredJson.reuploadGuidance).toContain('expiré');
    expect(expiredJson.reuploadGuidance).toContain('voyageurs');
  });

  it('auto-registers high-confidence OCR scan, formats PRD reception email with verified ID attachment, and enforces strict idempotency across duplicate webhooks', async () => {
    const created = await createTestBooking({
      code: 'TS-REC-001',
      checkInDate: '2026-12-22',
      checkOutDate: '2026-12-26', // 4 nights
      numGuests: 1,
    });
    const stayAuth = { 'X-Stay-Token': created.magicToken };
    const adminAuth = { 'X-Admin-Api-Key': TEST_ADMIN_KEY };

    // Complete arrival time, parking + notes, and Keyless personal email first
    const intakeRes = await patchIntake(
      new Request(`http://localhost:3000/api/bookings/${created.booking.id}/intake`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({
          estimatedArrivalTime: '16:00',
          parkingRequired: true,
          parkingNotes: 'Podium Level P3, Bay B-215',
          guestEmail: 'ahmed.alawi@example.com',
        }),
      }),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(intakeRes.status).toBe(200);

    // High-confidence OCR scan (0.98) -> registers guest -> advances to ready_for_reception -> creates pending draft (auto_send=false)
    ocrProvider.nextOutput = {
      provider: 'gemini',
      confidenceScore: 0.98,
      qualityFlags: [],
      detectedDocumentCount: 1,
      payload: {
        full_name: 'Ahmed Zaki Alawi',
        first_name: 'Ahmed',
        last_name: 'Zaki Alawi',
        document_type: 'passport',
        document_number: 'A12345678',
        nationality: 'UAE',
        date_of_birth: '1990-05-14',
        expiry_date: '2030-05-14',
        confidence_score: 0.98,
      },
    };

    const formValid = new FormData();
    formValid.append(
      'file',
      new File([VALID_JPEG_BYTES], 'ahmed-passport.jpg', { type: 'image/jpeg' })
    );

    const ocrRes = await runOcrEndpoint(
      new Request(
        `http://localhost:3000/api/bookings/${created.booking.id}/documents/ocr`,
        {
          method: 'POST',
          headers: stayAuth,
          body: formValid,
        }
      ),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(ocrRes.status).toBe(200);
    const ocrJson = (await ocrRes.json()) as {
      accepted: boolean;
      ocr: {
        full_name: string;
        document_type: string;
        document_number: string;
        confidence_score: number;
      };
      booking: { status: string };
      receptionDispatch: {
        action: string;
        dispatch: { status: string; recipientEmail: string; bodyText: string };
      };
    };
    expect(ocrJson.accepted).toBe(true);
    expect(ocrJson.ocr.full_name).toBe('Ahmed Zaki Alawi');
    expect(ocrJson.ocr.document_type).toBe('passport');
    expect(ocrJson.ocr.confidence_score).toBe(0.98);
    expect(ocrJson.booking.status).toBe('ready_for_reception');
    expect(ocrJson.receptionDispatch.action).toBe('draft_created');
    expect(ocrJson.receptionDispatch.dispatch.status).toBe('draft');
    expect(ocrJson.receptionDispatch.dispatch.recipientEmail).toBe(
      'reception.priveb@damacmaison-dubai.ae'
    );
    expect(emailTransport.sentMessages).toHaveLength(0);

    // Verify exact PRD template formatting in draft
    const bodyText = ocrJson.receptionDispatch.dispatch.bodyText;
    expect(bodyText).toContain('Check-in: 2026-12-22 (from 15:00)');
    expect(bodyText).toContain('Check-out: 2026-12-26 (by 12:00)');
    expect(bodyText).toContain('N. of nights: 4');
    expect(bodyText).toContain('N. of guests: 1');
    expect(bodyText).toContain('Guest name: Ahmed Zaki Alawi');
    expect(bodyText).toContain(
      'Apt: 2215 Damac Maison Prive B, Marasi Drive, Business Bay, Dubai, UAE'
    );
    expect(bodyText).toContain('Find attached below the IDs for verification.');
    expect(bodyText).toContain('TruStay Vacation Home Rentals');

    // Admin 1-click Approve & Send
    const approveRes = await postReceptionEmail(
      new Request(
        `http://localhost:3000/api/bookings/${created.booking.id}/reception-email`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'webhook-evt-1001',
            ...adminAuth,
          },
          body: JSON.stringify({
            action: 'approve_and_send',
            approvedBy: 'ops@trustay.ae',
          }),
        }
      ),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(approveRes.status).toBe(201);
    const approveJson = (await approveRes.json()) as {
      deduplicated: boolean;
      action: string;
      dispatch: { status: string; providerMessageId: string };
    };
    expect(approveJson.deduplicated).toBe(false);
    expect(approveJson.action).toBe('sent');
    expect(approveJson.dispatch.status).toBe('sent');
    expect(emailTransport.sentMessages).toHaveLength(1);
    expect(emailTransport.sentMessages[0]!.attachments).toHaveLength(1);
    expect(emailTransport.sentMessages[0]!.attachments[0]!.filename).toContain(
      'Ahmed_Zaki_Alawi_passport.jpg'
    );

    // Duplicate webhook #1 (same Idempotency-Key) -> deduplicated, NO double send
    const dup1 = await postReceptionEmail(
      new Request(
        `http://localhost:3000/api/bookings/${created.booking.id}/reception-email`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'webhook-evt-1001',
            ...adminAuth,
          },
          body: JSON.stringify({ action: 'approve_and_send' }),
        }
      ),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(dup1.status).toBe(200);
    const dup1Json = (await dup1.json()) as { deduplicated: boolean; action: string };
    expect(dup1Json.deduplicated).toBe(true);
    expect(dup1Json.action).toBe('already_sent');

    // Duplicate webhook #2 (different Idempotency-Key on same already-sent booking) -> STILL deduplicated!
    const dup2 = await postReceptionEmail(
      new Request(
        `http://localhost:3000/api/bookings/${created.booking.id}/reception-email`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'webhook-evt-9999-retry',
            ...adminAuth,
          },
          body: JSON.stringify({ action: 'trigger' }),
        }
      ),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(dup2.status).toBe(200);
    const dup2Json = (await dup2.json()) as { deduplicated: boolean; action: string };
    expect(dup2Json.deduplicated).toBe(true);
    expect(dup2Json.action).toBe('already_sent');
    expect(emailTransport.sentMessages).toHaveLength(1);

    // GET reception-email returns sent dispatch
    const statusRes = await getReceptionEmail(
      new Request(
        `http://localhost:3000/api/bookings/${created.booking.id}/reception-email`,
        { headers: adminAuth }
      ),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(statusRes.status).toBe(200);
  });

  it('auto-sends reception email immediately when admin_settings.autoSendReceptionEmail is true', async () => {
    const toggleRes = await patchAdminSettings(
      new Request('http://localhost:3000/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Api-Key': TEST_ADMIN_KEY,
        },
        body: JSON.stringify({ autoSendReceptionEmail: true }),
      })
    );
    expect(toggleRes.status).toBe(200);

    const created = await createTestBooking({
      code: 'TS-AUTO-002',
      numGuests: 1,
    });
    const stayAuth = { 'X-Stay-Token': created.magicToken };

    await patchIntake(
      new Request(`http://localhost:3000/api/bookings/${created.booking.id}/intake`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({
          estimatedArrivalTime: '15:30',
          parkingRequired: false,
          guestEmail: 'auto.guest@example.com',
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
    const ocrJson = (await ocrRes.json()) as {
      booking: { receptionEmailSent: boolean };
      receptionDispatch: { action: string; dispatch: { status: string } };
    };
    expect(ocrJson.receptionDispatch.action).toBe('sent');
    expect(ocrJson.receptionDispatch.dispatch.status).toBe('sent');
    expect(ocrJson.booking.receptionEmailSent).toBe(true);
    expect(emailTransport.sentMessages).toHaveLength(1);
  });

  it('renders a real TruStay Booking Agreement & Tax Invoice PDF via Puppeteer, stores metadata privately, and delivers a signed link in chat', async () => {
    const created = await createTestBooking({
      code: 'TS-PDF-001',
      checkInDate: '2026-12-22',
      checkOutDate: '2026-12-25', // 3 nights
      numGuests: 1,
    });
    const stayAuth = { 'X-Stay-Token': created.magicToken };

    // Verify HTML template contains all mandatory PRD invoice & agreement fields
    const unit = buildSeededPriveUnit();
    const bookingRecord = (await repo.findBookingById(created.booking.id))!;
    const financial = computeFinancialBreakdown(bookingRecord, unit);
    expect(financial.nights).toBe(3);
    expect(financial.nightlyRateAed).toBe(780);
    expect(financial.cleaningFeeAed).toBe(250);
    expect(financial.tourismDirhamTotalAed).toBe(30);
    expect(financial.securityDepositAed).toBe(1500);

    const renderedHtml = buildTruStayPdfHtml({
      booking: bookingRecord,
      unit,
      guests: [],
      financial,
      docType: 'agreement_and_invoice',
      invoiceNumber: 'TS-INV-CHECK',
      issuedDateIso: '2026-12-20',
      trn: '104289105300003',
    });
    expect(renderedHtml).toContain('TruStay');
    expect(renderedHtml).toContain('2215 Damac Maison Prive B');
    expect(renderedHtml).toContain('BUS-PRI-4XHKY');
    expect(renderedHtml).toContain('Dubai Tourism Dirham Fee');
    expect(renderedHtml).toContain('AED 1500.00');

    // Run real Puppeteer Chrome PDF rendering when Chromium/Chrome/Edge is available on host
    expect(resolveChromiumExecutablePath()).toBeTruthy();

    // Guest cannot generate/access booking PDFs containing apartment address BEFORE ID registration
    const blockedPdfRes = await generatePdf(
      new Request(`http://localhost:3000/api/bookings/${created.booking.id}/pdfs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({
          docType: 'agreement_and_invoice',
          deliverInChat: true,
        }),
      }),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(blockedPdfRes.status).toBe(403);
    expect(
      ((await blockedPdfRes.json()) as { error: { code: string } }).error.code
    ).toBe(ERROR_CODES.ID_REGISTRATION_REQUIRED);

    // Complete guest ID registration first (1/1 verified ID) -> unlocks PDF access for guest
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

    const pdfRes = await generatePdf(
      new Request(`http://localhost:3000/api/bookings/${created.booking.id}/pdfs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({
          docType: 'agreement_and_invoice',
          deliverInChat: true,
        }),
      }),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(pdfRes.status).toBe(201);
    const pdfJson = (await pdfRes.json()) as {
      document: {
        id: string;
        invoiceNumber: string;
        sizeBytes: number;
        financialBreakdown: { totalAed: number; tourismDirhamTotalAed: number };
      };
      signedUrl: string;
      signedUrlExpiresInSeconds: number;
      chatMessage: { id: string; sender: string; metadata: { bookingDocumentId: string } };
    };

    expect(pdfJson.document.sizeBytes).toBeGreaterThan(5000);
    expect(pdfJson.document.financialBreakdown.tourismDirhamTotalAed).toBe(30);
    expect(pdfJson.signedUrlExpiresInSeconds).toBe(900);
    expect(assertShortLivedSignedUrl(pdfJson.signedUrl)).toBe(pdfJson.signedUrl);
    expect(pdfJson.chatMessage.sender).toBe('bot');
    expect(pdfJson.chatMessage.metadata.bookingDocumentId).toBe(pdfJson.document.id);

    // Verify stored bytes in private vault are a genuine %PDF- document
    const storedPdfMeta = await repo.findBookingDocumentById(
      pdfJson.document.id,
      created.booking.id
    );
    expect(storedPdfMeta).not.toBeNull();
    const rawPdfBytes = await storage.downloadDocument(storedPdfMeta!.storagePath);
    expect(rawPdfBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // Mint fresh 15-min signed URL via GET /api/bookings/[id]/pdfs/[pdfId]/signed-url
    const signedRes = await getPdfSignedUrl(
      new Request(
        `http://localhost:3000/api/bookings/${created.booking.id}/pdfs/${pdfJson.document.id}/signed-url`,
        { headers: stayAuth }
      ),
      {
        params: Promise.resolve({
          id: created.booking.id,
          pdfId: pdfJson.document.id,
        }),
      }
    );
    expect(signedRes.status).toBe(200);

    // List PDFs metadata
    const listRes = await listPdfs(
      new Request(`http://localhost:3000/api/bookings/${created.booking.id}/pdfs`, {
        headers: stayAuth,
      }),
      { params: Promise.resolve({ id: created.booking.id }) }
    );
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as { documents: unknown[] };
    expect(listJson.documents).toHaveLength(1);
  }, 30_000);

  it('stores flight and maintenance uploads privately and purges expired post-checkout documents with audit logs', async () => {
    // Old booking checked out > 90 days ago (should be purged)
    const oldBooking = await createTestBooking({
      code: 'TS-OLD-PURGE',
      checkInDate: '2025-01-01',
      checkOutDate: '2025-01-05',
      numGuests: 1,
    });
    // Recent active booking (must NOT be purged)
    const freshBooking = await createTestBooking({
      code: 'TS-FRESH-KEEP',
      checkInDate: '2026-12-22',
      checkOutDate: '2026-12-28',
      numGuests: 1,
    });

    // Upload flight + maintenance documents onto old booking
    const flightForm = new FormData();
    flightForm.append(
      'file',
      new File([VALID_PNG_BYTES], 'emirates-flight.png', { type: 'image/png' })
    );
    flightForm.append('category', 'flight');
    const flightRes = await uploadDocument(
      new Request(
        `http://localhost:3000/api/bookings/${oldBooking.booking.id}/documents`,
        {
          method: 'POST',
          headers: { 'X-Stay-Token': oldBooking.magicToken },
          body: flightForm,
        }
      ),
      { params: Promise.resolve({ id: oldBooking.booking.id }) }
    );
    expect(flightRes.status).toBe(201);
    const flightJson = (await flightRes.json()) as { documentId: string };

    const maintForm = new FormData();
    maintForm.append(
      'file',
      new File([VALID_JPEG_BYTES], 'ac-issue.jpg', { type: 'image/jpeg' })
    );
    maintForm.append('category', 'maintenance');
    const maintRes = await uploadDocument(
      new Request(
        `http://localhost:3000/api/bookings/${freshBooking.booking.id}/documents`,
        {
          method: 'POST',
          headers: { 'X-Stay-Token': freshBooking.magicToken },
          body: maintForm,
        }
      ),
      { params: Promise.resolve({ id: freshBooking.booking.id }) }
    );
    expect(maintRes.status).toBe(201);
    const maintJson = (await maintRes.json()) as { documentId: string };

    // Dry-run purge reports old booking without deleting
    const dryRes = await runRetentionPurge(
      new Request('http://localhost:3000/api/admin/retention/purge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Api-Key': TEST_ADMIN_KEY,
        },
        body: JSON.stringify({ dryRun: true }),
      })
    );
    expect(dryRes.status).toBe(200);
    const dryJson = (await dryRes.json()) as {
      report: { dryRun: boolean; purgedUploadedDocumentsCount: number };
    };
    expect(dryJson.report.dryRun).toBe(true);
    expect(dryJson.report.purgedUploadedDocumentsCount).toBe(1);
    expect(storage.deletedPaths).toHaveLength(0);

    // Live purge deletes expired booking objects & leaves fresh booking intact
    const liveRes = await runRetentionPurge(
      new Request('http://localhost:3000/api/admin/retention/purge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Api-Key': TEST_ADMIN_KEY,
        },
        body: JSON.stringify({ dryRun: false, actorId: 'nightly-cron' }),
      })
    );
    expect(liveRes.status).toBe(200);
    const liveJson = (await liveRes.json()) as {
      report: { purgedUploadedDocumentsCount: number; failedDeletionsCount: number };
    };
    expect(liveJson.report.purgedUploadedDocumentsCount).toBe(1);
    expect(liveJson.report.failedDeletionsCount).toBe(0);
    expect(storage.deletedPaths).toHaveLength(1);
    expect(repo.auditLogs.some((l) => l.action === 'retention.documents_purged')).toBe(
      true
    );

    // Purged document returns 410 DOCUMENT_PURGED; fresh booking maintenance photo still mints 15-min signed URL
    const purgedSignedRes = await getDocumentSignedUrl(
      new Request(
        `http://localhost:3000/api/bookings/${oldBooking.booking.id}/documents/${flightJson.documentId}/signed-url`,
        { headers: { 'X-Stay-Token': oldBooking.magicToken } }
      ),
      {
        params: Promise.resolve({
          id: oldBooking.booking.id,
          guestId: flightJson.documentId,
        }),
      }
    );
    expect(purgedSignedRes.status).toBe(410);

    const freshSignedRes = await getDocumentSignedUrl(
      new Request(
        `http://localhost:3000/api/bookings/${freshBooking.booking.id}/documents/${maintJson.documentId}/signed-url`,
        { headers: { 'X-Stay-Token': freshBooking.magicToken } }
      ),
      {
        params: Promise.resolve({
          id: freshBooking.booking.id,
          guestId: maintJson.documentId,
        }),
      }
    );
    expect(freshSignedRes.status).toBe(200);
  });

  it('rejects raw public bucket URLs or unsigned storage URLs via runtime guard', () => {
    expect(() =>
      assertShortLivedSignedUrl(
        'https://proj.supabase.co/storage/v1/object/public/id-documents/passport.jpg'
      )
    ).toThrowError();
    expect(() =>
      assertShortLivedSignedUrl('https://my-bucket.s3.me-central-1.amazonaws.com/id.jpg')
    ).toThrowError();
    expect(
      assertShortLivedSignedUrl(
        'https://my-bucket.s3.me-central-1.amazonaws.com/id.jpg?X-Amz-Signature=abc123'
      )
    ).toContain('X-Amz-Signature=');
  });
});
