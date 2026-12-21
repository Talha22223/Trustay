'use client';

import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Lock,
  MailCheck,
  RefreshCw,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { DocumentType, OcrStatus } from '@/types/domain';

export interface StaffGuestDetail {
  id: string;
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  documentType: DocumentType;
  documentNumber: string;
  nationality: string;
  dateOfBirth: string;
  expiryDate: string;
  documentMimeType: string;
  hasPrivateDocument: boolean;
  ocrConfidence: number | null;
  ocrStatus: OcrStatus;
  ocrFlags: string[];
  verifiedByStaff: boolean;
  isPrimary: boolean;
}

interface SideBySideIdVerifierProps {
  bookingId: string;
  reservationCode: string;
  receptionEmail: string;
  receptionEmailSent: boolean;
  guests: StaffGuestDetail[];
  adminHeaders: Record<string, string>;
  staffEmail: string;
  onClose: () => void;
  onUpdated: (message: string) => Promise<void>;
}

export function SideBySideIdVerifier({
  bookingId,
  reservationCode,
  receptionEmail,
  receptionEmailSent,
  guests,
  adminHeaders,
  staffEmail,
  onClose,
  onUpdated,
}: SideBySideIdVerifierProps) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const activeGuest = guests[selectedIdx] ?? null;

  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState(activeGuest?.fullName ?? '');
  const [documentType, setDocumentType] = useState<DocumentType>(
    activeGuest?.documentType ?? 'passport'
  );
  const [documentNumber, setDocumentNumber] = useState(activeGuest?.documentNumber ?? '');
  const [nationality, setNationality] = useState(activeGuest?.nationality ?? '');
  const [dateOfBirth, setDateOfBirth] = useState(activeGuest?.dateOfBirth ?? '');
  const [expiryDate, setExpiryDate] = useState(activeGuest?.expiryDate ?? '');

  useEffect(() => {
    if (!activeGuest) return;
    setFullName(activeGuest.fullName);
    setDocumentType(activeGuest.documentType);
    setDocumentNumber(activeGuest.documentNumber);
    setNationality(activeGuest.nationality);
    setDateOfBirth(activeGuest.dateOfBirth);
    setExpiryDate(activeGuest.expiryDate);
  }, [activeGuest]);

  const loadSignedPreview = useCallback(async () => {
    if (!activeGuest || !activeGuest.hasPrivateDocument) {
      setSignedUrl(null);
      return;
    }
    setLoadingUrl(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/bookings/${encodeURIComponent(bookingId)}/documents/${encodeURIComponent(
          activeGuest.id
        )}/signed-url`,
        { headers: adminHeaders }
      );
      const json = (await res.json()) as {
        signedUrl?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.signedUrl) {
        throw new Error(json.error?.message || 'Unable to load 15-min signed preview.');
      }
      setSignedUrl(json.signedUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed.');
      setSignedUrl(null);
    } finally {
      setLoadingUrl(false);
    }
  }, [activeGuest, adminHeaders, bookingId]);

  useEffect(() => {
    void loadSignedPreview();
  }, [loadSignedPreview]);

  async function saveGuestChanges(andSendReceptionEmail: boolean): Promise<void> {
    if (!activeGuest) return;
    setSaving(true);
    setError(null);
    try {
      const patchRes = await fetch(
        `/api/bookings/${encodeURIComponent(bookingId)}/guests/${encodeURIComponent(
          activeGuest.id
        )}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...adminHeaders,
          },
          body: JSON.stringify({
            fullName,
            documentType,
            documentNumber,
            nationality,
            dateOfBirth,
            expiryDate,
            verifiedByStaff: true,
            ocrStatus: 'verified',
          }),
        }
      );
      const patchJson = (await patchRes.json()) as { error?: { message?: string } };
      if (!patchRes.ok) {
        throw new Error(patchJson.error?.message || 'Failed to save guest OCR fields.');
      }

      if (andSendReceptionEmail) {
        const emailRes = await fetch(
          `/api/bookings/${encodeURIComponent(bookingId)}/reception-email`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...adminHeaders,
            },
            body: JSON.stringify({
              action: 'approve_and_send',
              approvedBy: staffEmail,
            }),
          }
        );
        const emailJson = (await emailRes.json()) as {
          action?: string;
          error?: { message?: string };
        };
        if (!emailRes.ok) {
          throw new Error(
            emailJson.error?.message || 'Guest saved, but reception email failed.'
          );
        }
        await onUpdated(
          `Verified ${fullName} and dispatched reception email (${emailJson.action ?? 'sent'}) to ${receptionEmail}.`
        );
        onClose();
        return;
      }

      await onUpdated(`Saved & verified OCR fields for ${fullName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1A14]/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Side-by-Side ID Verification"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#E9DEC9] bg-[#FBF8F3] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E9DEC9] bg-white px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-[#1F1A14]">
              Side-by-Side ID Verification · {reservationCode}
            </h2>
            <p className="text-xs text-[#665B4C]">
              Building Reception Target: <span className="font-mono">{receptionEmail}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FBF8F3] text-[#665B4C] hover:bg-[#F6ECCE]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {guests.length > 1 && (
          <div className="flex gap-2 border-b border-[#E9DEC9] bg-white/60 px-6 py-2.5">
            {guests.map((g, idx) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  idx === selectedIdx
                    ? 'bg-[#B8860B] text-white'
                    : 'border border-[#E9DEC9] bg-white text-[#1F1A14]'
                }`}
              >
                {idx + 1}. {g.fullName} {g.verifiedByStaff ? '✓' : ''}
              </button>
            ))}
          </div>
        )}

        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-6 md:grid-cols-2">
          {/* Left Pane: 15-Minute Signed Private Document Preview */}
          <div className="flex flex-col rounded-2xl border border-[#E9DEC9] bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7A5907]">
                <Lock className="h-3.5 w-3.5 text-[#B8860B]" />
                <span>Private Encrypted Scan (15-min Signed URL)</span>
              </span>
              <button
                type="button"
                onClick={() => void loadSignedPreview()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#FBF8F3] px-2 py-1 text-[11px] font-semibold text-[#5A4D3F] hover:bg-[#F6ECCE]"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Refresh URL</span>
              </button>
            </div>

            <div className="flex min-h-[300px] flex-1 items-center justify-center overflow-hidden rounded-xl border border-[#EFE6D6] bg-[#FBF8F3] p-2">
              {loadingUrl ? (
                <Loader2 className="h-6 w-6 animate-spin text-[#B8860B]" />
              ) : signedUrl && activeGuest ? (
                activeGuest.documentMimeType === 'application/pdf' ? (
                  <div className="space-y-2 text-center">
                    <p className="text-xs font-semibold text-[#1F1A14]">
                      Encrypted PDF ID Document
                    </p>
                    <a
                      href={signedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#B8860B] px-3.5 py-2 text-xs font-semibold text-white"
                    >
                      <span>Open Signed PDF</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={signedUrl}
                    alt={`Private ID scan for ${activeGuest.fullName}`}
                    className="max-h-[360px] w-auto rounded-lg object-contain"
                  />
                )
              ) : (
                <p className="text-xs text-[#665B4C]">
                  No active private document available (purged or not uploaded).
                </p>
              )}
            </div>

            {activeGuest && (
              <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                <span className="rounded-full bg-[#F6ECCE] px-2.5 py-0.5 font-semibold text-[#7A5907]">
                  OCR Status: {activeGuest.ocrStatus}
                </span>
                {activeGuest.ocrConfidence !== null && (
                  <span className="rounded-full bg-[#FBF8F3] px-2.5 py-0.5 font-mono text-[#4E4438]">
                    Confidence: {(activeGuest.ocrConfidence * 100).toFixed(0)}%
                  </span>
                )}
                {activeGuest.ocrFlags.length > 0 && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-900">
                    Flags: {activeGuest.ocrFlags.join(', ')}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right Pane: Editable OCR Fields & 1-Click Approve & Send */}
          <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-[#E9DEC9] bg-white p-4">
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
                {error}
              </div>
            )}

            {activeGuest ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5A4D3F]">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm text-[#1F1A14]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5A4D3F]">
                      Document Type
                    </label>
                    <select
                      value={documentType}
                      onChange={(e) => setDocumentType(e.target.value as DocumentType)}
                      className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm text-[#1F1A14]"
                    >
                      <option value="passport">Passport</option>
                      <option value="emirates_id">Emirates ID</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5A4D3F]">
                      Document Number
                    </label>
                    <input
                      type="text"
                      value={documentNumber}
                      onChange={(e) => setDocumentNumber(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 font-mono text-sm text-[#1F1A14]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#5A4D3F]">
                    Nationality
                  </label>
                  <input
                    type="text"
                    value={nationality}
                    onChange={(e) => setNationality(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm text-[#1F1A14]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5A4D3F]">
                      Date of Birth
                    </label>
                    <input
                      type="date"
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm text-[#1F1A14]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5A4D3F]">
                      Expiry Date
                    </label>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm text-[#1F1A14]"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#665B4C]">
                No guest records submitted yet for this reservation.
              </p>
            )}

            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={saving || !activeGuest}
                onClick={() => void saveGuestChanges(false)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#C59B27] bg-[#F6ECCE] py-2.5 text-xs font-bold text-[#7A5907] hover:bg-[#EEDEA8] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{saving ? 'Saving...' : 'Save & Mark Guest Verified'}</span>
              </button>

              <button
                type="button"
                disabled={saving || !activeGuest}
                onClick={() => void saveGuestChanges(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] py-2.5 text-xs font-bold text-white shadow-sm hover:brightness-105 disabled:opacity-50"
              >
                <MailCheck className="h-4 w-4" />
                <span>
                  {receptionEmailSent
                    ? 'Verified (Reception Email Already Sent — Idempotent)'
                    : 'Approve & Send Reception Email'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
