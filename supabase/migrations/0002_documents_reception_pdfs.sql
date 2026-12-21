-- ============================================================================
-- TruStay AI Guest Concierge & Operations Automation System
-- Migration: 0002_documents_reception_pdfs.sql
-- Adds:
--   1. uploaded_documents (encrypted vault catalog for passport/ID/flight/maintenance/chat)
--   2. reception_dispatches (idempotent building reception email drafts & sends)
--   3. booking_documents (Booking Agreement & Tax Invoice PDF metadata)
--   4. Retention purge indexes & strict private-only URL constraints
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Uploaded Documents Vault Catalog (IDs, Flights, Maintenance, Attachments)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.uploaded_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  guest_id UUID REFERENCES public.guests(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  original_file_name TEXT NOT NULL,
  storage_bucket TEXT NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  private_uri TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INT NOT NULL,
  sha256 TEXT NOT NULL,
  ocr_result JSONB,
  ocr_status TEXT,
  purged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uploaded_documents_category_valid CHECK (
    category IN ('guest-id', 'passport', 'emirates_id', 'flight', 'maintenance', 'chat-attachment')
  ),
  CONSTRAINT uploaded_documents_mime_valid CHECK (
    mime_type IN ('image/jpeg', 'image/png', 'application/pdf')
  ),
  CONSTRAINT uploaded_documents_size_positive CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  CONSTRAINT uploaded_documents_private_uri_only CHECK (
    private_uri LIKE 'private://%' AND
    private_uri NOT ILIKE 'http://%' AND
    private_uri NOT ILIKE 'https://%'
  ),
  CONSTRAINT uploaded_documents_no_public_path CHECK (
    storage_path NOT ILIKE 'http://%' AND
    storage_path NOT ILIKE 'https://%' AND
    storage_path NOT LIKE '%..%'
  )
);

CREATE INDEX IF NOT EXISTS idx_uploaded_documents_booking_created
  ON public.uploaded_documents(booking_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_uploaded_documents_retention
  ON public.uploaded_documents(purged_at, booking_id)
  WHERE purged_at IS NULL;

DROP TRIGGER IF EXISTS trg_uploaded_documents_updated_at ON public.uploaded_documents;
CREATE TRIGGER trg_uploaded_documents_updated_at
  BEFORE UPDATE ON public.uploaded_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Automated Building Reception Email Dispatches (Idempotent)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reception_dispatches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  unit_id UUID NOT NULL REFERENCES public.units(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL UNIQUE,
  recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_text TEXT NOT NULL,
  attachment_guest_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft',
  provider TEXT,
  provider_message_id TEXT,
  approved_by TEXT,
  error_message TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT reception_dispatches_status_valid CHECK (
    status IN ('draft', 'sending', 'sent', 'failed')
  ),
  CONSTRAINT reception_dispatches_email_format CHECK (
    recipient_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  )
);

-- Guarantee at most ONE active/sent dispatch per booking even under concurrent webhooks
CREATE UNIQUE INDEX IF NOT EXISTS idx_reception_dispatches_one_active_per_booking
  ON public.reception_dispatches(booking_id)
  WHERE status IN ('draft', 'sending', 'sent');

CREATE INDEX IF NOT EXISTS idx_reception_dispatches_status_created
  ON public.reception_dispatches(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_reception_dispatches_updated_at ON public.reception_dispatches;
CREATE TRIGGER trg_reception_dispatches_updated_at
  BEFORE UPDATE ON public.reception_dispatches
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Generated Booking Agreement & Tax Invoice PDFs Metadata
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL,
  invoice_number TEXT NOT NULL UNIQUE,
  storage_bucket TEXT NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,
  private_uri TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'application/pdf',
  size_bytes INT NOT NULL,
  sha256 TEXT NOT NULL,
  financial_breakdown JSONB NOT NULL,
  delivered_message_id UUID REFERENCES public.messages(id) ON DELETE SET NULL,
  purged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT booking_documents_type_valid CHECK (
    doc_type IN ('booking_agreement', 'tax_invoice', 'agreement_and_invoice')
  ),
  CONSTRAINT booking_documents_mime_pdf CHECK (mime_type = 'application/pdf'),
  CONSTRAINT booking_documents_private_uri_only CHECK (
    private_uri LIKE 'private://%' AND
    private_uri NOT ILIKE 'http://%' AND
    private_uri NOT ILIKE 'https://%'
  )
);

CREATE INDEX IF NOT EXISTS idx_booking_documents_booking_created
  ON public.booking_documents(booking_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_booking_documents_updated_at ON public.booking_documents;
CREATE TRIGGER trg_booking_documents_updated_at
  BEFORE UPDATE ON public.booking_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Retention Purge Index on Guests + RLS on New Tables
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_guests_retention_unpurged
  ON public.guests(booking_id)
  WHERE purged_at IS NULL;

ALTER TABLE public.uploaded_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reception_dispatches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_documents ENABLE ROW LEVEL SECURITY;

COMMIT;
