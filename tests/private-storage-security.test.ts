import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  formatIdGateReply,
  formatMaintenanceConfirmation,
  HANDOFF_NOTICES_BY_LANGUAGE,
  LANGUAGE_LABELS,
  OCR_GUIDANCE_BY_LANGUAGE,
} from '@/lib/i18n/server-messages';
import {
  getDirection,
  LANGUAGE_OPTIONS,
  TRANSLATIONS,
} from '@/lib/i18n/translations';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import { SUPPORTED_LANGUAGES } from '@/types/domain';

const mockGetBucket = vi.fn();

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    storage: {
      getBucket: mockGetBucket,
      from: vi.fn(),
    },
  })),
}));

import {
  PostgresEncryptedPrivateStorage,
  ResilientPrivateIdStorage,
  signVaultUrlParams,
  SupabasePrivateIdStorage,
  verifySignedVaultUrlParams,
} from '@/server/storage/private-id-storage';

describe('Private ID Storage Security & Localization Parity', () => {
  afterEach(() => {
    vi.clearAllMocks();
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  it('refuses upload with PUBLIC_BUCKET_FORBIDDEN if Supabase bucket is public', async () => {
    process.env.SUPABASE_URL = 'https://example-project.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-secret-key';
    process.env.SUPABASE_PRIVATE_ID_BUCKET = 'id-documents';

    mockGetBucket.mockResolvedValueOnce({
      data: { id: 'id-documents', name: 'id-documents', public: true },
      error: null,
    });

    const storage = new SupabasePrivateIdStorage();
    try {
      await storage.uploadDocument({
        bookingId: 'booking-123',
        category: 'guest-id',
        originalFileName: 'passport.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]),
      });
      expect.fail('Expected PUBLIC_BUCKET_FORBIDDEN');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe(ERROR_CODES.PUBLIC_BUCKET_FORBIDDEN);
    }
  });

  it('preserves exact initial English greeting, brand names, and RTL/LTR direction across all 20 languages', () => {
    expect(TRANSLATIONS.en.greetingFull).toBe(
      "Hello and welcome to TruStay! I'm your AI Guest Concierge. I'm here to help you with everything you need during your stay. How can I assist you today?"
    );

    expect(SUPPORTED_LANGUAGES).toHaveLength(20);
    expect(LANGUAGE_OPTIONS).toHaveLength(20);

    expect(getDirection('ar')).toBe('rtl');
    expect(getDirection('ur')).toBe('rtl');
    expect(getDirection('fa')).toBe('rtl');
    expect(getDirection('en')).toBe('ltr');
    expect(getDirection('fr')).toBe('ltr');
    expect(getDirection('hi')).toBe('ltr');
    expect(getDirection('ru')).toBe('ltr');
    expect(getDirection('zh')).toBe('ltr');
    expect(getDirection('ja')).toBe('ltr');
    expect(getDirection('uk')).toBe('ltr');

    for (const lang of SUPPORTED_LANGUAGES) {
      expect(TRANSLATIONS[lang].greetingFull).toContain('TruStay');
      expect(TRANSLATIONS[lang].poweredBy).toContain('AL Bayan AI');
      expect(TRANSLATIONS[lang].actions.keyless).toContain('Keyless');
      expect(TRANSLATIONS[lang].actions.maintenance.length).toBeGreaterThan(2);
      expect(LANGUAGE_LABELS[lang]).toBeTruthy();
      expect(OCR_GUIDANCE_BY_LANGUAGE[lang].intro.length).toBeGreaterThan(5);
      expect(HANDOFF_NOTICES_BY_LANGUAGE[lang].emergency.length).toBeGreaterThan(5);
      expect(formatIdGateReply(lang, 0, 1).length).toBeGreaterThan(20);
      expect(
        formatMaintenanceConfirmation({
          language: lang,
          ticketNumber: 'MT-TEST-01',
          unitName: 'Unit 2215',
        })
      ).toContain('MT-TEST-01');
    }
  });

  it('enforces 15-minute HMAC signed URL verification for the encrypted Postgres private vault', () => {
    process.env.MAGIC_LINK_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef';
    const now = Math.floor(Date.now() / 1000);
    const validExp = now + 600;
    const validSig = signVaultUrlParams({
      bucket: 'id-documents',
      storagePath: 'bookings/b1/guest-id/test.jpg',
      expUnixSeconds: validExp,
    });

    const verified = verifySignedVaultUrlParams({
      bucket: 'id-documents',
      storagePath: 'bookings/b1/guest-id/test.jpg',
      exp: String(validExp),
      signature: validSig,
      nowUnixSeconds: now,
    });
    expect(verified.storagePath).toBe('bookings/b1/guest-id/test.jpg');

    // Expired link rejected
    expect(() =>
      verifySignedVaultUrlParams({
        bucket: 'id-documents',
        storagePath: 'bookings/b1/guest-id/test.jpg',
        exp: String(now - 5),
        signature: signVaultUrlParams({
          bucket: 'id-documents',
          storagePath: 'bookings/b1/guest-id/test.jpg',
          expUnixSeconds: now - 5,
        }),
        nowUnixSeconds: now,
      })
    ).toThrow(AppError);

    // Tampered signature rejected
    expect(() =>
      verifySignedVaultUrlParams({
        bucket: 'id-documents',
        storagePath: 'bookings/b1/guest-id/test.jpg',
        exp: String(validExp),
        signature: `${validSig}tampered`,
        nowUnixSeconds: now,
      })
    ).toThrow(AppError);

    // Lifetime > 15 min rejected
    const tooLongExp = now + 3600;
    expect(() =>
      verifySignedVaultUrlParams({
        bucket: 'id-documents',
        storagePath: 'bookings/b1/guest-id/test.jpg',
        exp: String(tooLongExp),
        signature: signVaultUrlParams({
          bucket: 'id-documents',
          storagePath: 'bookings/b1/guest-id/test.jpg',
          expUnixSeconds: tooLongExp,
        }),
        nowUnixSeconds: now,
      })
    ).toThrow(AppError);
  });

  it('never falls back to Postgres vault on PUBLIC_BUCKET_FORBIDDEN security violation', async () => {
    process.env.SUPABASE_URL = 'https://example-project.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-secret-key';
    process.env.SUPABASE_PRIVATE_ID_BUCKET = 'id-documents';
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
    process.env.MAGIC_LINK_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef';
    ResilientPrivateIdStorage.resetCircuitBreaker();

    mockGetBucket.mockResolvedValueOnce({
      data: { id: 'id-documents', name: 'id-documents', public: true },
      error: null,
    });

    const resilient = new ResilientPrivateIdStorage(
      new SupabasePrivateIdStorage(),
      new PostgresEncryptedPrivateStorage()
    );

    try {
      await resilient.uploadDocument({
        bookingId: 'booking-123',
        category: 'guest-id',
        originalFileName: 'passport.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]),
      });
      expect.fail('Expected PUBLIC_BUCKET_FORBIDDEN');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe(ERROR_CODES.PUBLIC_BUCKET_FORBIDDEN);
    } finally {
      delete process.env.DATABASE_URL;
      delete process.env.MAGIC_LINK_SECRET;
    }
  });
});
