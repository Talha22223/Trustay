-- ============================================================================
-- TruStay AI Guest Concierge & Operations Automation System
-- Migration: 0006_twenty_languages.sql
-- Purpose: Expand bookings.preferred_lang and messages.language constraints
--          to all 20 supported languages:
--          en, ar, hi, ru, fr, zh, de, ur, es, it,
--          pt, tr, fa, tl, bn, nl, ko, ja, pl, uk
-- ============================================================================

BEGIN;

ALTER TABLE public.bookings
  DROP CONSTRAINT IF EXISTS bookings_lang_valid;

ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_lang_valid CHECK (
    preferred_lang IN (
      'en', 'ar', 'hi', 'ru', 'fr', 'zh', 'de', 'ur', 'es', 'it',
      'pt', 'tr', 'fa', 'tl', 'bn', 'nl', 'ko', 'ja', 'pl', 'uk'
    )
  );

ALTER TABLE public.messages
  DROP CONSTRAINT IF EXISTS messages_language_valid;

ALTER TABLE public.messages
  ADD CONSTRAINT messages_language_valid CHECK (
    language IN (
      'en', 'ar', 'hi', 'ru', 'fr', 'zh', 'de', 'ur', 'es', 'it',
      'pt', 'tr', 'fa', 'tl', 'bn', 'nl', 'ko', 'ja', 'pl', 'uk'
    )
  );

COMMIT;
