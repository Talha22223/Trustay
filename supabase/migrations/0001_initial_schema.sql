-- ============================================================================
-- TruStay AI Guest Concierge & Operations Automation System
-- Migration: 0001_initial_schema.sql
-- Target: PostgreSQL 15+ / Supabase PostgreSQL
-- Security: Row Level Security enabled on all tables; private-only ID storage
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Reusable updated_at trigger function
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Properties / Units
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  det_unit_code TEXT UNIQUE,
  reception_email TEXT NOT NULL,
  google_maps_url TEXT,
  check_in_time TEXT NOT NULL DEFAULT '15:00',
  check_out_time TEXT NOT NULL DEFAULT '12:00',
  wifi_ssid TEXT,
  wifi_password TEXT,
  parking_level TEXT,
  parking_bay TEXT,
  parking_instructions TEXT,
  facilities_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  house_rules TEXT,
  local_tips JSONB NOT NULL DEFAULT '[]'::jsonb,
  checkout_instructions TEXT,
  keyless_ios_url TEXT NOT NULL DEFAULT 'https://apps.apple.com/app/id1639087100',
  keyless_android_url TEXT NOT NULL DEFAULT 'https://play.google.com/store/search?q=ALMUHARK%20Keyless&c=apps',
  nightly_rate_aed NUMERIC(10, 2),
  cleaning_fee_aed NUMERIC(10, 2),
  tourism_dirham_per_night_aed NUMERIC(10, 2) DEFAULT 10.00,
  security_deposit_aed NUMERIC(10, 2) DEFAULT 1500.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT units_reception_email_format CHECK (reception_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  CONSTRAINT units_check_in_time_format CHECK (check_in_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  CONSTRAINT units_check_out_time_format CHECK (check_out_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
);

DROP TRIGGER IF EXISTS trg_units_updated_at ON public.units;
CREATE TRIGGER trg_units_updated_at
  BEFORE UPDATE ON public.units
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Bookings
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id UUID NOT NULL REFERENCES public.units(id) ON DELETE RESTRICT,
  reservation_code TEXT UNIQUE NOT NULL,
  source TEXT NOT NULL DEFAULT 'direct',
  check_in_date DATE NOT NULL,
  check_out_date DATE NOT NULL,
  num_guests INT NOT NULL,
  estimated_arrival_time TEXT,
  parking_required BOOLEAN,
  parking_notes TEXT,
  guest_email TEXT,
  guest_phone TEXT,
  preferred_lang TEXT NOT NULL DEFAULT 'en',
  status TEXT NOT NULL DEFAULT 'pending_info',
  reception_email_sent BOOLEAN NOT NULL DEFAULT FALSE,
  reception_email_sent_at TIMESTAMPTZ,
  keyless_added BOOLEAN NOT NULL DEFAULT FALSE,
  det_registered BOOLEAN NOT NULL DEFAULT FALSE,
  total_amount_aed NUMERIC(10, 2),
  magic_token_version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT bookings_source_valid CHECK (source IN ('airbnb', 'booking', 'direct')),
  CONSTRAINT bookings_dates_valid CHECK (check_out_date > check_in_date),
  CONSTRAINT bookings_num_guests_positive CHECK (num_guests >= 1 AND num_guests <= 20),
  CONSTRAINT bookings_arrival_time_format CHECK (
    estimated_arrival_time IS NULL OR estimated_arrival_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  ),
  CONSTRAINT bookings_lang_valid CHECK (preferred_lang IN ('en', 'ar', 'fr', 'hi')),
  CONSTRAINT bookings_status_valid CHECK (
    status IN ('pending_info', 'partial_info', 'ready_for_reception', 'completed')
  ),
  CONSTRAINT bookings_magic_token_version_positive CHECK (magic_token_version >= 1)
);

CREATE INDEX IF NOT EXISTS idx_bookings_unit_status ON public.bookings(unit_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_check_in_date ON public.bookings(check_in_date);
CREATE INDEX IF NOT EXISTS idx_bookings_status_created ON public.bookings(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_bookings_updated_at ON public.bookings;
CREATE TRIGGER trg_bookings_updated_at
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Guests & Private Encrypted ID Documents
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.guests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  first_name TEXT,
  last_name TEXT,
  document_type TEXT NOT NULL,
  document_number TEXT NOT NULL,
  nationality TEXT NOT NULL,
  date_of_birth DATE NOT NULL,
  expiry_date DATE NOT NULL,
  document_storage_bucket TEXT NOT NULL DEFAULT 'id-documents',
  document_storage_path TEXT NOT NULL,
  document_file_url TEXT,
  document_mime_type TEXT NOT NULL,
  document_sha256 TEXT,
  ocr_confidence NUMERIC(3, 2),
  ocr_status TEXT NOT NULL DEFAULT 'manual_review',
  ocr_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  verified_by_staff BOOLEAN NOT NULL DEFAULT FALSE,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  purged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT guests_document_type_valid CHECK (document_type IN ('passport', 'emirates_id')),
  CONSTRAINT guests_document_mime_valid CHECK (
    document_mime_type IN ('image/jpeg', 'image/png', 'application/pdf')
  ),
  CONSTRAINT guests_no_public_document_url CHECK (
    document_file_url IS NULL OR (
      document_file_url NOT ILIKE 'http://%' AND
      document_file_url NOT ILIKE 'https://%' AND
      document_file_url LIKE 'private://%'
    )
  ),
  CONSTRAINT guests_ocr_confidence_range CHECK (
    ocr_confidence IS NULL OR (ocr_confidence >= 0.00 AND ocr_confidence <= 1.00)
  ),
  CONSTRAINT guests_ocr_status_valid CHECK (
    ocr_status IN ('pending', 'verified', 'needs_reupload', 'manual_review')
  ),
  CONSTRAINT guests_dob_before_expiry CHECK (expiry_date > date_of_birth)
);

CREATE INDEX IF NOT EXISTS idx_guests_booking_id ON public.guests(booking_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_guests_booking_doc_unique
  ON public.guests(booking_id, document_type, document_number);

DROP TRIGGER IF EXISTS trg_guests_updated_at ON public.guests;
CREATE TRIGGER trg_guests_updated_at
  BEFORE UPDATE ON public.guests
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Chat Messages
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  sender TEXT NOT NULL,
  content TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT messages_sender_valid CHECK (sender IN ('guest', 'bot', 'staff')),
  CONSTRAINT messages_language_valid CHECK (language IN ('en', 'ar', 'fr', 'hi'))
);

CREATE INDEX IF NOT EXISTS idx_messages_booking_created ON public.messages(booking_id, created_at ASC);

-- ----------------------------------------------------------------------------
-- 5. Audit Logs (Compliance, State Transitions & PII Access Trail)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  unit_id UUID REFERENCES public.units(id) ON DELETE SET NULL,
  actor_type TEXT NOT NULL,
  actor_id TEXT,
  action TEXT NOT NULL,
  previous_state JSONB,
  new_state JSONB,
  ip_address INET,
  user_agent TEXT,
  request_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT audit_logs_actor_type_valid CHECK (actor_type IN ('guest', 'staff', 'system'))
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_booking_created ON public.audit_logs(booking_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action_created ON public.audit_logs(action, created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. Admin Settings (Singleton Operational Policy)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1,
  auto_send_reception_email BOOLEAN NOT NULL DEFAULT FALSE,
  retention_days INT NOT NULL DEFAULT 90,
  ops_alert_email TEXT,
  ops_whatsapp_number TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT admin_settings_singleton CHECK (id = 1),
  CONSTRAINT admin_settings_retention_range CHECK (retention_days >= 7 AND retention_days <= 365)
);

DROP TRIGGER IF EXISTS trg_admin_settings_updated_at ON public.admin_settings;
CREATE TRIGGER trg_admin_settings_updated_at
  BEFORE UPDATE ON public.admin_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.admin_settings (id, auto_send_reception_email, retention_days)
VALUES (1, FALSE, 90)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 7. Row Level Security (Deny public/anon direct reads; backend-only access)
-- ----------------------------------------------------------------------------
ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_settings ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 8. Supabase Private Storage Bucket for Passports & Emirates IDs
--    Strictly private (public = false). Zero public read access.
--    Files are served exclusively via short-TTL signed URLs (900 seconds).
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'id-documents',
      'id-documents',
      FALSE,
      10485760,
      ARRAY['image/jpeg', 'image/png', 'application/pdf']
    )
    ON CONFLICT (id) DO UPDATE
      SET public = FALSE,
          file_size_limit = EXCLUDED.file_size_limit,
          allowed_mime_types = EXCLUDED.allowed_mime_types;

    -- Explicitly disallow public/anon access on storage.objects for id-documents
    IF EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'storage' AND table_name = 'objects'
    ) THEN
      DROP POLICY IF EXISTS "deny_public_id_documents_select" ON storage.objects;
      CREATE POLICY "deny_public_id_documents_select"
        ON storage.objects
        FOR SELECT
        TO anon, authenticated
        USING (bucket_id <> 'id-documents');
    END IF;
  END IF;
END;
$$;

COMMIT;
