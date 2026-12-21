-- ============================================================================
-- TruStay AI Guest Concierge & Operations Automation System
-- Migration: 0003_streaming_handoff_workers_det.sql
-- Adds:
--   1. Staff takeover & Keyless/DET timestamp columns on bookings
--   2. pre_arrival_reminders (idempotent T-48h & T-24h nudge queue/log)
--   3. ops_alerts (Slack/WhatsApp emergency, low-confidence & Keyless alerts)
--   4. staff_sessions (short-lived auditable tokens for DET Chrome Extension)
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Extend bookings for Staff Takeover, Keyless & DET Provisioning
-- ----------------------------------------------------------------------------
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS needs_staff_takeover BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS handoff_reason TEXT,
  ADD COLUMN IF NOT EXISTS handoff_triggered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS keyless_added_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS keyless_added_by TEXT,
  ADD COLUMN IF NOT EXISTS det_registered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS det_registered_by TEXT;

CREATE INDEX IF NOT EXISTS idx_bookings_takeover
  ON public.bookings(needs_staff_takeover)
  WHERE needs_staff_takeover = TRUE;

CREATE INDEX IF NOT EXISTS idx_bookings_keyless_pending
  ON public.bookings(status, keyless_added)
  WHERE keyless_added = FALSE;

CREATE INDEX IF NOT EXISTS idx_bookings_det_pending
  ON public.bookings(status, det_registered)
  WHERE det_registered = FALSE;

-- ----------------------------------------------------------------------------
-- 2. Pre-Arrival Reminders (Idempotent T-48h and T-24h Worker Queue)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pre_arrival_reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  reminder_type TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'chat',
  status TEXT NOT NULL DEFAULT 'queued',
  scheduled_for TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ,
  message_content TEXT NOT NULL,
  provider_message_id TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT pre_arrival_reminders_type_valid CHECK (
    reminder_type IN ('t_48h', 't_24h')
  ),
  CONSTRAINT pre_arrival_reminders_channel_valid CHECK (
    channel IN ('whatsapp', 'chat', 'email')
  ),
  CONSTRAINT pre_arrival_reminders_status_valid CHECK (
    status IN ('queued', 'sent', 'skipped', 'failed')
  ),
  CONSTRAINT pre_arrival_reminders_unique_per_window UNIQUE (booking_id, reminder_type)
);

CREATE INDEX IF NOT EXISTS idx_pre_arrival_reminders_status_scheduled
  ON public.pre_arrival_reminders(status, scheduled_for);

DROP TRIGGER IF EXISTS trg_pre_arrival_reminders_updated_at ON public.pre_arrival_reminders;
CREATE TRIGGER trg_pre_arrival_reminders_updated_at
  BEFORE UPDATE ON public.pre_arrival_reminders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Ops Alerts (Slack / WhatsApp Emergency Handoff & Keyless Cards)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ops_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  unit_id UUID REFERENCES public.units(id) ON DELETE SET NULL,
  alert_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'high',
  summary TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  channels_notified JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  acknowledged_by TEXT,
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ops_alerts_type_valid CHECK (
    alert_type IN (
      'emergency_handoff',
      'human_request',
      'low_confidence',
      'keyless_provisioning',
      'det_registration'
    )
  ),
  CONSTRAINT ops_alerts_severity_valid CHECK (
    severity IN ('critical', 'high', 'medium', 'info')
  ),
  CONSTRAINT ops_alerts_status_valid CHECK (
    status IN ('pending', 'sent', 'partial', 'failed', 'acknowledged')
  )
);

CREATE INDEX IF NOT EXISTS idx_ops_alerts_booking_created
  ON public.ops_alerts(booking_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ops_alerts_status_severity
  ON public.ops_alerts(status, severity, created_at DESC);

DROP TRIGGER IF EXISTS trg_ops_alerts_updated_at ON public.ops_alerts;
CREATE TRIGGER trg_ops_alerts_updated_at
  BEFORE UPDATE ON public.ops_alerts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Short-Lived Staff Sessions (Auditable DET Chrome Extension Auth)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_email TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'det_prefill',
  token_jti TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT staff_sessions_email_format CHECK (
    staff_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  )
);

CREATE INDEX IF NOT EXISTS idx_staff_sessions_jti_active
  ON public.staff_sessions(token_jti)
  WHERE revoked_at IS NULL;

-- ----------------------------------------------------------------------------
-- 5. Enable Row Level Security on New Tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.pre_arrival_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ops_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_sessions ENABLE ROW LEVEL SECURITY;

COMMIT;
