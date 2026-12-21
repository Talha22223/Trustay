import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDirection, TRANSLATIONS } from '@/lib/i18n/translations';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';

const mockGetBucket = vi.fn();

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    storage: {
      getBucket: mockGetBucket,
      from: vi.fn(),
    },
  })),
}));

import { SupabasePrivateIdStorage } from '@/server/storage/private-id-storage';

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

  it('preserves exact initial English greeting and brand names across EN/AR/FR/HI with AR RTL', () => {
    expect(TRANSLATIONS.en.greetingFull).toBe(
      "Hello and welcome to TruStay! I'm your AI Guest Concierge. I'm here to help you with everything you need during your stay. How can I assist you today?"
    );

    expect(getDirection('ar')).toBe('rtl');
    expect(getDirection('en')).toBe('ltr');
    expect(getDirection('fr')).toBe('ltr');
    expect(getDirection('hi')).toBe('ltr');

    for (const lang of ['en', 'ar', 'fr', 'hi'] as const) {
      expect(TRANSLATIONS[lang].greetingFull).toContain('TruStay');
      expect(TRANSLATIONS[lang].poweredBy).toContain('AL Bayan AI');
      expect(TRANSLATIONS[lang].actions.keyless).toContain('Keyless');
    }
  });
});
