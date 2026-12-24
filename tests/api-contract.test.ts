import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  GET as getAdminMaintenance,
} from '@/app/api/admin/maintenance/route';
import {
  PATCH as patchAdminMaintenance,
} from '@/app/api/admin/maintenance/[ticketId]/route';
import {
  GET as getAdminSettings,
  PATCH as patchAdminSettings,
} from '@/app/api/admin/settings/route';
import { POST as createBooking } from '@/app/api/bookings/route';
import { GET as getBooking } from '@/app/api/bookings/[id]/route';
import { POST as uploadDocument } from '@/app/api/bookings/[id]/documents/route';
import { GET as getSignedUrl } from '@/app/api/bookings/[id]/documents/[guestId]/signed-url/route';
import { POST as registerGuest } from '@/app/api/bookings/[id]/guests/route';
import { PATCH as patchIntake } from '@/app/api/bookings/[id]/intake/route';
import { PATCH as patchLanguage } from '@/app/api/bookings/[id]/language/route';
import {
  GET as getMaintenanceRequests,
  POST as postMaintenanceRequest,
} from '@/app/api/bookings/[id]/maintenance/route';
import {
  GET as getMessages,
  POST as postMessage,
} from '@/app/api/bookings/[id]/messages/route';
import { GET as getBookingQr } from '@/app/api/bookings/[id]/qr/route';
import { POST as transitionBooking } from '@/app/api/bookings/[id]/transition/route';
import {
  GET as getHealth,
  OPTIONS as optionsHealth,
} from '@/app/api/health/route';
import {
  GET as resolveQrGet,
  POST as resolveQrPost,
} from '@/app/api/qr/resolve/route';
import { setServiceOverrides } from '@/server/container';
import { ERROR_CODES } from '@/server/errors/app-error';
import { resetRateLimiterStore } from '@/server/http/rate-limit';
import {
  ContractTestEmailTransport,
  ContractTestOcrProvider,
  ContractTestPrivateStorage,
  ContractTestRepository,
} from './helpers/contract-fakes';

const TEST_ADMIN_KEY = 'trustay-contract-test-admin-key-2026';
const TEST_MAGIC_SECRET = 'trustay-contract-test-hmac-secret-at-least-32-chars';

const VALID_JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const VALID_PDF_BYTES = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF');

describe('TruStay REST API Contract Tests', () => {
  let repo: ContractTestRepository;
  let storage: ContractTestPrivateStorage;
  let emailTransport: ContractTestEmailTransport;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
    process.env.ALLOWED_ORIGINS = 'http://localhost:3000';
    process.env.ADMIN_API_KEY = TEST_ADMIN_KEY;
    process.env.MAGIC_LINK_SECRET = TEST_MAGIC_SECRET;
    process.env.SUPABASE_PRIVATE_ID_BUCKET = 'id-documents';
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    resetRateLimiterStore();
    repo = new ContractTestRepository();
    storage = new ContractTestPrivateStorage();
    emailTransport = new ContractTestEmailTransport();
    setServiceOverrides({
      repo,
      storage,
      ocrProvider: new ContractTestOcrProvider(),
      emailTransport,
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

  async function seedTestBooking(code = 'TS-2215-9001', numGuests = 2) {
    const req = new Request('http://localhost:3000/api/bookings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Api-Key': TEST_ADMIN_KEY,
      },
      body: JSON.stringify({
        detUnitCode: 'BUS-PRI-4XHKY',
        reservationCode: code,
        source: 'airbnb',
        checkInDate: '2026-12-20',
        checkOutDate: '2026-12-24',
        numGuests,
        guestPhone: '+971501234567',
        preferredLang: 'en',
        totalAmountAed: 3410,
      }),
    });

    const res = await createBooking(req);
    expect(res.status).toBe(201);
    return (await res.json()) as {
      booking: { id: string; reservationCode: string; status: string };
      magicToken: string;
      stayUrl: string;
      qrSvg: string;
    };
  }

  it('enforces CORS policy, security headers, and health contract', async () => {
    const preflightAllowed = await optionsHealth(
      new Request('http://localhost:3000/api/health', {
        method: 'OPTIONS',
        headers: { Origin: 'http://localhost:3000' },
      })
    );
    expect(preflightAllowed.status).toBe(204);
    expect(preflightAllowed.headers.get('access-control-allow-origin')).toBe(
      'http://localhost:3000'
    );

    const preflightBlocked = await optionsHealth(
      new Request('http://localhost:3000/api/health', {
        method: 'OPTIONS',
        headers: { Origin: 'https://malicious.example' },
      })
    );
    expect(preflightBlocked.status).toBe(403);

    const healthRes = await getHealth(
      new Request('http://localhost:3000/api/health', {
        headers: { Origin: 'http://localhost:3000' },
      })
    );
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('cache-control')).toBe('no-store');
    expect(healthRes.headers.get('x-request-id')).toMatch(/^req_/);
    expect(healthRes.headers.get('x-ratelimit-limit')).toBe('90');

    const body = (await healthRes.json()) as { status: string; database: string };
    expect(body.status).toBe('ok');
    expect(body.database).toBe('connected');
  });

  it('resolves QR magic-link URL, persists preferred_lang=ar, and issues HttpOnly session cookie', async () => {
    const created = await seedTestBooking('TS-2215-ARABIC', 1);
    expect(created.qrSvg).toContain('<svg');
    expect(created.stayUrl).toContain('/stay/TS-2215-ARABIC?token=');

    const qrRes = await getBookingQr(
      new Request('http://localhost:3000/api/bookings/TS-2215-ARABIC/qr', {
        headers: { 'X-Admin-Api-Key': TEST_ADMIN_KEY },
      }),
      { params: Promise.resolve({ id: 'TS-2215-ARABIC' }) }
    );
    expect(qrRes.status).toBe(200);

    const resolveUrl = `http://localhost:3000/api/qr/resolve?qr=${encodeURIComponent(
      created.stayUrl
    )}&lang=ar`;
    const resolveRes = await resolveQrGet(new Request(resolveUrl));
    expect(resolveRes.status).toBe(200);

    const setCookie = resolveRes.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain('trustay_stay_session=');
    expect(setCookie.toLowerCase()).toContain('httponly');

    const resolvedJson = (await resolveRes.json()) as {
      authMethod: string;
      stay: {
        propertyDetailsUnlocked: boolean;
        intake: { isIdRegistrationComplete: boolean };
        booking: { preferredLang: string; status: string };
        unit: {
          name: string;
          detUnitCode: string | null;
          wifiSsid: string | null;
          wifiPassword: string | null;
        };
      };
    };
    expect(resolvedJson.authMethod).toBe('magic_token');
    expect(resolvedJson.stay.booking.preferredLang).toBe('ar');
    expect(resolvedJson.stay.booking.status).toBe('pending_info');
    // Property & apartment details MUST remain redacted before guest ID registration
    expect(resolvedJson.stay.propertyDetailsUnlocked).toBe(false);
    expect(resolvedJson.stay.intake.isIdRegistrationComplete).toBe(false);
    expect(resolvedJson.stay.unit.name).toBe('TruStay Residence');
    expect(resolvedJson.stay.unit.detUnitCode).toBeNull();
    expect(resolvedJson.stay.unit.wifiSsid).toBeNull();
    expect(resolvedJson.stay.unit.wifiPassword).toBeNull();

    const badRes = await resolveQrGet(
      new Request(
        `http://localhost:3000/api/qr/resolve?code=TS-2215-ARABIC&token=${created.magicToken}tampered`
      )
    );
    expect(badRes.status).toBe(401);
    const badJson = (await badRes.json()) as {
      error: { code: string; requestId: string };
    };
    expect(badJson.error.code).toBe(ERROR_CODES.INVALID_MAGIC_TOKEN);
    expect(badJson.error.requestId).toBeTruthy();
  });

  it('supports phone verification fallback and enforces auth rate limiting', async () => {
    await seedTestBooking('TS-2215-PHONE', 1);

    const wrongPhoneRes = await resolveQrPost(
      new Request('http://localhost:3000/api/qr/resolve', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '198.51.100.10',
        },
        body: JSON.stringify({
          reservationCode: 'TS-2215-PHONE',
          phone: '+971509999999',
        }),
      })
    );
    expect(wrongPhoneRes.status).toBe(401);
    const wrongJson = (await wrongPhoneRes.json()) as { error: { code: string } };
    expect(wrongJson.error.code).toBe(ERROR_CODES.PHONE_VERIFICATION_FAILED);

    const okPhoneRes = await resolveQrPost(
      new Request('http://localhost:3000/api/qr/resolve', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '198.51.100.10',
        },
        body: JSON.stringify({
          reservationCode: 'TS-2215-PHONE',
          phone: '0501234567',
          preferredLang: 'fr',
        }),
      })
    );
    expect(okPhoneRes.status).toBe(200);
    const okJson = (await okPhoneRes.json()) as {
      authMethod: string;
      stay: { booking: { preferredLang: string } };
    };
    expect(okJson.authMethod).toBe('phone_verification');
    expect(okJson.stay.booking.preferredLang).toBe('fr');

    let rateLimitedStatus = 0;
    let rateLimitedCode = '';
    for (let i = 0; i < 16; i += 1) {
      const attempt = await resolveQrPost(
        new Request('http://localhost:3000/api/qr/resolve', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Forwarded-For': '198.51.100.99',
          },
          body: JSON.stringify({
            reservationCode: 'TS-2215-PHONE',
            phone: '+971509999999',
          }),
        })
      );
      if (attempt.status === 429) {
        rateLimitedStatus = attempt.status;
        const json = (await attempt.json()) as { error: { code: string } };
        rateLimitedCode = json.error.code;
        expect(attempt.headers.get('retry-after')).toBeTruthy();
        break;
      }
    }
    expect(rateLimitedStatus).toBe(429);
    expect(rateLimitedCode).toBe(ERROR_CODES.RATE_LIMITED);
  });

  it('enforces full booking state machine, intake validation, private ID uploads, and chat concierge', async () => {
    const created = await seedTestBooking('TS-2215-FLOW', 2);
    const stayAuth = { 'X-Stay-Token': created.magicToken };

    const langRes = await patchLanguage(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW/language', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({ preferredLang: 'ru' }),
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    expect(langRes.status).toBe(200);
    const ruLangJson = (await langRes.json()) as { booking: { preferredLang: string } };
    expect(ruLangJson.booking.preferredLang).toBe('ru');

    const urLangRes = await patchLanguage(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW/language', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({ preferredLang: 'ur' }),
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    expect(urLangRes.status).toBe(200);
    expect(((await urLangRes.json()) as { booking: { preferredLang: string } }).booking.preferredLang).toBe('ur');

    const badEmailRes = await patchIntake(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW/intake', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({
          estimatedArrivalTime: '16:30',
          guestEmail: 'hidden@guest.airbnb.com',
          parkingRequired: true,
        }),
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    expect(badEmailRes.status).toBe(400);
    const badEmailJson = (await badEmailRes.json()) as {
      error: { code: string; details: { issues: Array<{ path: string }> } };
    };
    expect(badEmailJson.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect(badEmailJson.error.details.issues.length).toBeGreaterThanOrEqual(2);

    const intakeRes = await patchIntake(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW/intake', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({
          estimatedArrivalTime: '16:30',
          guestEmail: 'ahmed.alawi@example.com',
          parkingRequired: true,
          parkingNotes: 'Podium Level P3, Bay B-215 — Silver Lexus DXB 44210',
        }),
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    expect(intakeRes.status).toBe(200);
    const intakeJson = (await intakeRes.json()) as {
      booking: { status: string; guestEmail: string };
      intake: {
        isComplete: boolean;
        requiredGuestCount: number;
        completedGuestCount: number;
      };
      transitionsApplied: string[];
    };
    expect(intakeJson.booking.status).toBe('partial_info');
    expect(intakeJson.transitionsApplied).toEqual(['partial_info']);
    expect(intakeJson.intake.isComplete).toBe(false);

    const prematureTransition = await transitionBooking(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW/transition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({ targetStatus: 'ready_for_reception' }),
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    expect(prematureTransition.status).toBe(422);
    const prematureJson = (await prematureTransition.json()) as {
      error: { code: string };
    };
    expect(prematureJson.error.code).toBe(ERROR_CODES.INTAKE_INCOMPLETE);

    const spoofedForm = new FormData();
    spoofedForm.append(
      'file',
      new File([Buffer.from('not-a-real-jpeg')], 'fake.jpg', { type: 'image/jpeg' })
    );
    const spoofedRes = await uploadDocument(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW/documents', {
        method: 'POST',
        headers: stayAuth,
        body: spoofedForm,
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    expect(spoofedRes.status).toBe(415);

    const uploadGuest1Form = new FormData();
    uploadGuest1Form.append(
      'file',
      new File([VALID_JPEG_BYTES], 'passport-1.jpg', { type: 'image/jpeg' })
    );
    const doc1Res = await uploadDocument(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW/documents', {
        method: 'POST',
        headers: stayAuth,
        body: uploadGuest1Form,
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    expect(doc1Res.status).toBe(201);
    const doc1Json = (await doc1Res.json()) as {
      document: {
        privateUri: string;
        storagePath: string;
        mimeType: 'image/jpeg';
        sha256: string;
        signedUrlExpiresInSeconds: number;
      };
    };
    expect(doc1Json.document.privateUri).toMatch(/^private:\/\/id-documents\//);
    expect(doc1Json.document.signedUrlExpiresInSeconds).toBeLessThanOrEqual(900);

    const g1Res = await registerGuest(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW/guests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({
          fullName: 'Ahmed Zaki Alawi',
          documentType: 'passport',
          documentNumber: 'A12345678',
          nationality: 'UAE',
          dateOfBirth: '1990-05-14',
          expiryDate: '2030-05-14',
          documentStoragePath: doc1Json.document.storagePath,
          documentMimeType: doc1Json.document.mimeType,
          documentSha256: doc1Json.document.sha256,
        }),
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    expect(g1Res.status).toBe(201);
    const g1Json = (await g1Res.json()) as {
      guest: { id: string; documentNumberMasked: string };
      booking: { status: string };
      intake: { isIdRegistrationComplete: boolean };
    };
    expect(g1Json.booking.status).toBe('partial_info');
    expect(g1Json.guest.documentNumberMasked).toBe('•••••5678');
    expect(g1Json.intake.isIdRegistrationComplete).toBe(false);

    // With only 1/2 guest IDs submitted, apartment details & Wi-Fi in chat remain locked
    const gatedStayRes = await getBooking(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW', {
        headers: stayAuth,
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    const gatedStayJson = (await gatedStayRes.json()) as {
      stay: {
        propertyDetailsUnlocked: boolean;
        unit: { name: string; wifiPassword: string | null };
      };
    };
    expect(gatedStayJson.stay.propertyDetailsUnlocked).toBe(false);
    expect(gatedStayJson.stay.unit.name).toBe('TruStay Residence');
    expect(gatedStayJson.stay.unit.wifiPassword).toBeNull();

    const gatedChatRes = await postMessage(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({
          content: 'ما هي كلمة مرور الواي فاي؟',
          language: 'ar',
        }),
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    expect(gatedChatRes.status).toBe(201);
    const gatedChatJson = (await gatedChatRes.json()) as {
      botMessage: { content: string };
    };
    expect(gatedChatJson.botMessage.content).not.toContain('PriveBay2215!Stay');
    expect(gatedChatJson.botMessage.content).toContain('تسجيل الهوية');

    const signedUrlRes = await getSignedUrl(
      new Request(
        `http://localhost:3000/api/bookings/TS-2215-FLOW/documents/${g1Json.guest.id}/signed-url`,
        { headers: stayAuth }
      ),
      {
        params: Promise.resolve({
          id: 'TS-2215-FLOW',
          guestId: g1Json.guest.id,
        }),
      }
    );
    expect(signedUrlRes.status).toBe(200);
    const signedUrlJson = (await signedUrlRes.json()) as {
      signedUrl: string;
      expiresInSeconds: number;
    };
    expect(signedUrlJson.expiresInSeconds).toBe(900);
    expect(signedUrlJson.signedUrl).toContain('token=');

    const uploadGuest2Form = new FormData();
    uploadGuest2Form.append(
      'file',
      new File([VALID_PDF_BYTES], 'emirates-id-2.pdf', { type: 'application/pdf' })
    );
    const doc2Res = await uploadDocument(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW/documents', {
        method: 'POST',
        headers: stayAuth,
        body: uploadGuest2Form,
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    expect(doc2Res.status).toBe(201);
    const doc2Json = (await doc2Res.json()) as {
      document: { storagePath: string; mimeType: 'application/pdf'; sha256: string };
    };

    const g2Res = await registerGuest(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW/guests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({
          fullName: 'Layla Hassan Alawi',
          documentType: 'emirates_id',
          documentNumber: '784-1992-1234567-1',
          nationality: 'UAE',
          dateOfBirth: '1992-08-22',
          expiryDate: '2029-08-22',
          documentStoragePath: doc2Json.document.storagePath,
          documentMimeType: doc2Json.document.mimeType,
          documentSha256: doc2Json.document.sha256,
        }),
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    expect(g2Res.status).toBe(201);
    const g2Json = (await g2Res.json()) as {
      booking: { status: string };
      intake: { isComplete: boolean; completedGuestCount: number };
      transitionsApplied: string[];
      receptionDispatch: { action: string; dispatch: { status: string } } | null;
    };
    expect(g2Json.booking.status).toBe('ready_for_reception');
    expect(g2Json.intake.isComplete).toBe(true);
    expect(g2Json.intake.completedGuestCount).toBe(2);
    expect(g2Json.transitionsApplied).toEqual(['ready_for_reception']);
    // Since autoSendReceptionEmail defaults to false, a pending draft is created automatically
    expect(g2Json.receptionDispatch?.action).toBe('draft_created');
    expect(g2Json.receptionDispatch?.dispatch.status).toBe('draft');

    const g3Res = await registerGuest(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW/guests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({
          fullName: 'Extra Guest',
          documentType: 'passport',
          documentNumber: 'Z9999999',
          nationality: 'UK',
          dateOfBirth: '1995-01-01',
          expiryDate: '2031-01-01',
          documentStoragePath: doc2Json.document.storagePath,
          documentMimeType: 'application/pdf',
        }),
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    expect(g3Res.status).toBe(409);

    const completeRes = await transitionBooking(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW/transition', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Api-Key': TEST_ADMIN_KEY,
        },
        body: JSON.stringify({
          targetStatus: 'completed',
          receptionEmailSent: true,
          keylessAdded: true,
          detRegistered: true,
        }),
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    expect(completeRes.status).toBe(200);
    const completeJson = (await completeRes.json()) as {
      booking: { status: string; receptionEmailSent: boolean; keylessAdded: boolean };
    };
    expect(completeJson.booking.status).toBe('completed');
    expect(completeJson.booking.receptionEmailSent).toBe(true);
    expect(completeJson.booking.keylessAdded).toBe(true);

    const chatRes = await postMessage(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({
          content: 'ما هي كلمة مرور الواي فاي؟',
          language: 'ar',
        }),
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    expect(chatRes.status).toBe(201);
    const chatJson = (await chatRes.json()) as {
      guestMessage: { sender: string; language: string };
      botMessage: { sender: string; content: string; language: string };
    };
    expect(chatJson.guestMessage.sender).toBe('guest');
    expect(chatJson.botMessage.sender).toBe('bot');
    expect(chatJson.botMessage.language).toBe('ar');
    expect(chatJson.botMessage.content).toContain('TruStay-PriveB-2215');
    expect(chatJson.botMessage.content).toContain('PriveBay2215!Stay');

    const historyRes = await getMessages(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW/messages', {
        headers: stayAuth,
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    expect(historyRes.status).toBe(200);
    const historyJson = (await historyRes.json()) as { messages: unknown[] };
    expect(historyJson.messages).toHaveLength(4);

    const stayGetRes = await getBooking(
      new Request('http://localhost:3000/api/bookings/TS-2215-FLOW', {
        headers: stayAuth,
      }),
      { params: Promise.resolve({ id: 'TS-2215-FLOW' }) }
    );
    expect(stayGetRes.status).toBe(200);
    const unlockedStayJson = (await stayGetRes.json()) as {
      stay: {
        propertyDetailsUnlocked: boolean;
        unit: { name: string; detUnitCode: string; wifiSsid: string; wifiPassword: string };
      };
    };
    expect(unlockedStayJson.stay.propertyDetailsUnlocked).toBe(true);
    expect(unlockedStayJson.stay.unit.name).toBe('2215 Damac Maison Prive B');
    expect(unlockedStayJson.stay.unit.detUnitCode).toBe('BUS-PRI-4XHKY');
    expect(unlockedStayJson.stay.unit.wifiSsid).toBe('TruStay-PriveB-2215');
    expect(unlockedStayJson.stay.unit.wifiPassword).toBe('PriveBay2215!Stay');
    expect(repo.auditLogs.some((l) => l.action === 'booking.status_transitioned')).toBe(
      true
    );
  });

  it('protects and updates admin_settings (auto_send_reception_email, retention_days)', async () => {
    const unauth = await getAdminSettings(
      new Request('http://localhost:3000/api/admin/settings')
    );
    expect(unauth.status).toBe(401);

    const patchRes = await patchAdminSettings(
      new Request('http://localhost:3000/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Api-Key': TEST_ADMIN_KEY,
        },
        body: JSON.stringify({
          autoSendReceptionEmail: true,
          retentionDays: 60,
          updatedBy: 'ops-manager@trustay.ae',
        }),
      })
    );
    expect(patchRes.status).toBe(200);
    const patchJson = (await patchRes.json()) as {
      settings: { autoSendReceptionEmail: boolean; retentionDays: number };
    };
    expect(patchJson.settings.autoSendReceptionEmail).toBe(true);
    expect(patchJson.settings.retentionDays).toBe(60);

    const getRes = await getAdminSettings(
      new Request('http://localhost:3000/api/admin/settings', {
        headers: { 'X-Admin-Api-Key': TEST_ADMIN_KEY },
      })
    );
    expect(getRes.status).toBe(200);
    const getJson = (await getRes.json()) as {
      settings: { autoSendReceptionEmail: boolean; retentionDays: number };
    };
    expect(getJson.settings.autoSendReceptionEmail).toBe(true);
    expect(getJson.settings.retentionDays).toBe(60);
  });

  it('gates maintenance requests before ID registration and routes submitted tickets with photo attachments to Maintenance Department and Admin Portal', async () => {
    const created = await seedTestBooking('TS-2215-MAINT', 1);
    const stayAuth = { 'X-Stay-Token': created.magicToken };
    const adminAuth = { 'X-Admin-Api-Key': TEST_ADMIN_KEY };

    // Blocked before ID registration
    const blockedMaint = await postMaintenanceRequest(
      new Request('http://localhost:3000/api/bookings/TS-2215-MAINT/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({
          category: 'ac_cooling',
          priority: 'high',
          description: 'Living room AC is blowing warm air.',
        }),
      }),
      { params: Promise.resolve({ id: 'TS-2215-MAINT' }) }
    );
    expect(blockedMaint.status).toBe(403);

    // Register 1/1 valid guest ID to unlock apartment portal
    const idUploadForm = new FormData();
    idUploadForm.append(
      'file',
      new File([VALID_JPEG_BYTES], 'passport.jpg', { type: 'image/jpeg' })
    );
    const idDocRes = await uploadDocument(
      new Request('http://localhost:3000/api/bookings/TS-2215-MAINT/documents', {
        method: 'POST',
        headers: stayAuth,
        body: idUploadForm,
      }),
      { params: Promise.resolve({ id: 'TS-2215-MAINT' }) }
    );
    const idDocJson = (await idDocRes.json()) as {
      document: { storagePath: string; mimeType: 'image/jpeg'; sha256: string };
    };
    const guestRes = await registerGuest(
      new Request('http://localhost:3000/api/bookings/TS-2215-MAINT/guests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({
          fullName: 'Nadia Hassan',
          documentType: 'passport',
          documentNumber: 'P98765432',
          nationality: 'UAE',
          dateOfBirth: '1991-04-12',
          expiryDate: '2030-04-12',
          documentStoragePath: idDocJson.document.storagePath,
          documentMimeType: idDocJson.document.mimeType,
          documentSha256: idDocJson.document.sha256,
        }),
      }),
      { params: Promise.resolve({ id: 'TS-2215-MAINT' }) }
    );
    expect(guestRes.status).toBe(201);

    // Upload maintenance issue photo privately
    const photoForm = new FormData();
    photoForm.append(
      'file',
      new File([VALID_JPEG_BYTES], 'ac-thermostat.jpg', { type: 'image/jpeg' })
    );
    photoForm.append('category', 'maintenance');
    const photoRes = await uploadDocument(
      new Request('http://localhost:3000/api/bookings/TS-2215-MAINT/documents', {
        method: 'POST',
        headers: stayAuth,
        body: photoForm,
      }),
      { params: Promise.resolve({ id: 'TS-2215-MAINT' }) }
    );
    expect(photoRes.status).toBe(201);
    const photoJson = (await photoRes.json()) as { documentId: string };

    // Submit Maintenance Request
    const maintRes = await postMaintenanceRequest(
      new Request('http://localhost:3000/api/bookings/TS-2215-MAINT/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({
          category: 'ac_cooling',
          priority: 'high',
          description: 'Living room AC thermostat shows E4 error and is not cooling.',
          allowEntryWhenAbsent: true,
          preferredContactNote: 'Available after 16:00',
          attachmentDocumentId: photoJson.documentId,
          attachmentFileName: 'ac-thermostat.jpg',
        }),
      }),
      { params: Promise.resolve({ id: 'TS-2215-MAINT' }) }
    );
    expect(maintRes.status).toBe(201);
    const maintJson = (await maintRes.json()) as {
      ticket: {
        id: string;
        ticketNumber: string;
        status: string;
        departmentNotifiedEmail: string;
        notificationChannels: string[];
      };
      chatMessage: { content: string };
    };
    expect(maintJson.ticket.ticketNumber).toMatch(/^MT-/);
    expect(maintJson.ticket.status).toBe('open');
    expect(maintJson.ticket.departmentNotifiedEmail).toBe('maintenance@trustay.ae');
    expect(maintJson.ticket.notificationChannels).toEqual(
      expect.arrayContaining(['ops_portal', 'email'])
    );
    expect(maintJson.chatMessage.content).toContain(maintJson.ticket.ticketNumber);

    // Email dispatched directly to Maintenance Dept with photo attached
    expect(emailTransport.sentMessages).toHaveLength(1);
    expect(emailTransport.sentMessages[0]!.to).toBe('maintenance@trustay.ae');
    expect(emailTransport.sentMessages[0]!.attachments).toHaveLength(1);

    // Guest can list their own booking tickets
    const guestListRes = await getMaintenanceRequests(
      new Request('http://localhost:3000/api/bookings/TS-2215-MAINT/maintenance', {
        headers: stayAuth,
      }),
      { params: Promise.resolve({ id: 'TS-2215-MAINT' }) }
    );
    expect(guestListRes.status).toBe(200);
    expect(((await guestListRes.json()) as { requests: unknown[] }).requests).toHaveLength(
      1
    );

    // Admin Maintenance Dept sees ticket and resolves it with staff note
    const adminListRes = await getAdminMaintenance(
      new Request('http://localhost:3000/api/admin/maintenance?status=open', {
        headers: adminAuth,
      })
    );
    expect(adminListRes.status).toBe(200);
    const adminListJson = (await adminListRes.json()) as {
      requests: Array<{ id: string; unitName: string; reservationCode: string }>;
    };
    expect(adminListJson.requests).toHaveLength(1);
    expect(adminListJson.requests[0]!.unitName).toBe('2215 Damac Maison Prive B');

    const resolveTicketRes = await patchAdminMaintenance(
      new Request(
        `http://localhost:3000/api/admin/maintenance/${maintJson.ticket.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...adminAuth },
          body: JSON.stringify({
            status: 'resolved',
            assignedTo: 'tech@trustay.ae',
            staffNotes: 'Replaced AC filter and reset thermostat.',
          }),
        }
      ),
      { params: Promise.resolve({ ticketId: maintJson.ticket.id }) }
    );
    expect(resolveTicketRes.status).toBe(200);
    const resolvedTicketJson = (await resolveTicketRes.json()) as {
      ticket: { status: string; resolvedAt: string | null };
      chatMessage: { content: string };
    };
    expect(resolvedTicketJson.ticket.status).toBe('resolved');
    expect(resolvedTicketJson.ticket.resolvedAt).toBeTruthy();
    expect(resolvedTicketJson.chatMessage.content).toContain(
      'Replaced AC filter and reset thermostat.'
    );
  });
});
