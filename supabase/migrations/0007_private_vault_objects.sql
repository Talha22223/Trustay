-- =============================================================================
-- TruStay AI Guest Concierge — Migration 0007
-- AES-256-GCM Encrypted Private Document Vault in PostgreSQL
-- Provides zero-pause private encrypted document storage (Passports, Emirates
-- IDs, Maintenance photos, Booking Agreement & Tax Invoice PDFs) with Row Level
-- Security enabled and 15-minute HMAC-signed URL access only.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.private_vault_objects (
  bucket TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  sha256 TEXT NOT NULL,
  iv BYTEA NOT NULL,
  auth_tag BYTEA NOT NULL,
  ciphertext BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (bucket, storage_path)
);

CREATE INDEX IF NOT EXISTS idx_private_vault_objects_created_at
  ON public.private_vault_objects (created_at DESC);

ALTER TABLE public.private_vault_objects ENABLE ROW LEVEL SECURITY;
