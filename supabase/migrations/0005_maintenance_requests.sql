-- ============================================================================
-- TruStay AI Guest Concierge & Operations Automation System
-- Migration: 0005_maintenance_requests.sql
-- Adds:
--   1. public.maintenance_requests (guest maintenance tickets routed to dept)
--   2. maintenance_email & maintenance_whatsapp_number on admin_settings
--   3. 'maintenance_request' alert type on public.ops_alerts
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Extend admin_settings for Maintenance Department Routing
-- ----------------------------------------------------------------------------
ALTER TABLE public.admin_settings
  ADD COLUMN IF NOT EXISTS maintenance_email TEXT,
  ADD COLUMN IF NOT EXISTS maintenance_whatsapp_number TEXT;

-- ----------------------------------------------------------------------------
-- 2. Extend ops_alerts check constraint to include 'maintenance_request'
-- ----------------------------------------------------------------------------
ALTER TABLE public.ops_alerts
  DROP CONSTRAINT IF EXISTS ops_alerts_type_valid;

ALTER TABLE public.ops_alerts
  ADD CONSTRAINT ops_alerts_type_valid CHECK (
    alert_type IN (
      'emergency_handoff',
      'human_request',
      'low_confidence',
      'keyless_provisioning',
      'det_registration',
      'maintenance_request'
    )
  );

-- ----------------------------------------------------------------------------
-- 3. Maintenance Requests Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.maintenance_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number TEXT UNIQUE NOT NULL,
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  unit_id UUID NOT NULL REFERENCES public.units(id) ON DELETE RESTRICT,
  category TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal',
  description TEXT NOT NULL,
  allow_entry_when_absent BOOLEAN NOT NULL DEFAULT FALSE,
  preferred_contact_note TEXT,
  attachment_document_id UUID REFERENCES public.uploaded_documents(id) ON DELETE SET NULL,
  attachment_file_name TEXT,
  department_notified_email TEXT,
  notification_channels JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'open',
  assigned_to TEXT,
  staff_notes TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT maintenance_requests_category_valid CHECK (
    category IN (
      'ac_cooling',
      'plumbing',
      'electrical',
      'wifi_tv_appliances',
      'keyless_lock',
      'housekeeping',
      'other'
    )
  ),
  CONSTRAINT maintenance_requests_priority_valid CHECK (
    priority IN ('normal', 'high', 'urgent')
  ),
  CONSTRAINT maintenance_requests_status_valid CHECK (
    status IN ('open', 'in_progress', 'resolved')
  )
);

CREATE INDEX IF NOT EXISTS idx_maintenance_requests_booking_created
  ON public.maintenance_requests(booking_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_maintenance_requests_status_priority
  ON public.maintenance_requests(status, priority, created_at DESC);

DROP TRIGGER IF EXISTS trg_maintenance_requests_updated_at ON public.maintenance_requests;
CREATE TRIGGER trg_maintenance_requests_updated_at
  BEFORE UPDATE ON public.maintenance_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.maintenance_requests ENABLE ROW LEVEL SECURITY;

COMMIT;
