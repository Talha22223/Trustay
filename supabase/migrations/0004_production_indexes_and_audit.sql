-- ============================================================================
-- TruStay AI Guest Concierge & Operations Automation System
-- Migration: 0004_production_indexes_and_audit.sql
-- Purpose: Production query scaling indexes on reservation_code, unit_id,
--          status, guest OCR status, and structured request_id audit traces.
-- ============================================================================

BEGIN;

-- Explicit indexes on bookings.reservation_code (exact & case-insensitive lookup)
CREATE INDEX IF NOT EXISTS idx_bookings_reservation_code
  ON public.bookings(reservation_code);

CREATE INDEX IF NOT EXISTS idx_bookings_reservation_code_lower
  ON public.bookings(LOWER(reservation_code));

-- Explicit indexes on bookings.unit_id and bookings.status for Ops pipeline filters
CREATE INDEX IF NOT EXISTS idx_bookings_unit_id
  ON public.bookings(unit_id);

CREATE INDEX IF NOT EXISTS idx_bookings_status
  ON public.bookings(status);

CREATE INDEX IF NOT EXISTS idx_bookings_unit_status_checkin
  ON public.bookings(unit_id, status, check_in_date ASC);

-- Operational verification & request trace indexes
CREATE INDEX IF NOT EXISTS idx_guests_booking_ocr_status
  ON public.guests(booking_id, ocr_status);

CREATE INDEX IF NOT EXISTS idx_audit_logs_request_id
  ON public.audit_logs(request_id)
  WHERE request_id IS NOT NULL;

COMMIT;
