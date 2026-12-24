'use client';

import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  IdCard,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { QuickActionId } from '@/components/concierge/QuickActionGrid';
import { TRANSLATIONS } from '@/lib/i18n/translations';
import {
  MAINTENANCE_CATEGORIES,
  MAINTENANCE_PRIORITIES,
  type DocumentType,
  type Language,
  type MaintenanceCategory,
  type MaintenancePriority,
  type OcrStatus,
  type StayBundle,
} from '@/types/domain';

interface QuickActionModalsProps {
  activeAction: QuickActionId | null;
  language: Language;
  stay: StayBundle;
  authHeaders: Record<string, string>;
  onClose: () => void;
  onSelectAction: (action: QuickActionId) => void;
  onRefreshStay: () => Promise<void>;
  onAskConcierge: (prompt: string) => Promise<void>;
}

interface UploadedGuestDocState {
  storagePath: string;
  mimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
  sha256: string;
  fileName: string;
  ocrStatus: OcrStatus;
  ocrConfidence: number | null;
  ocrFlags: string[];
}

export function QuickActionModals({
  activeAction,
  language,
  stay,
  authHeaders,
  onClose,
  onSelectAction,
  onRefreshStay,
  onAskConcierge,
}: QuickActionModalsProps) {
  const t = TRANSLATIONS[language];
  const { booking, unit, guests, intake } = stay;
  const propertyDetailsUnlocked = Boolean(
    stay.propertyDetailsUnlocked && intake.isIdRegistrationComplete
  );

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Check-in / Intake / Parking controlled fields
  const [arrivalTime, setArrivalTime] = useState(booking.estimatedArrivalTime ?? '15:00');
  const [parkingRequired, setParkingRequired] = useState<boolean>(
    booking.parkingRequired ?? false
  );
  const [parkingNotes, setParkingNotes] = useState(
    booking.parkingNotes ??
      (propertyDetailsUnlocked
        ? [unit.parkingLevel, unit.parkingBay].filter(Boolean).join(', ')
        : '')
  );
  const [guestEmail, setGuestEmail] = useState(booking.guestEmail ?? '');

  // Guest ID registration form
  const [uploadingId, setUploadingId] = useState(false);
  const [uploadedDoc, setUploadedDoc] = useState<UploadedGuestDocState | null>(null);
  const [fullName, setFullName] = useState('');
  const [docType, setDocType] = useState<DocumentType>('passport');
  const [docNumber, setDocNumber] = useState('');
  const [nationality, setNationality] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [expiryDate, setExpiryDate] = useState('');

  // Departure checklist state
  const [checkedCheckoutItems, setCheckedCheckoutItems] = useState<Record<number, boolean>>(
    {}
  );

  // Maintenance request form state
  const [maintCategory, setMaintCategory] = useState<MaintenanceCategory>('ac_cooling');
  const [maintPriority, setMaintPriority] = useState<MaintenancePriority>('normal');
  const [maintDescription, setMaintDescription] = useState('');
  const [maintAllowEntry, setMaintAllowEntry] = useState(false);
  const [maintContactNote, setMaintContactNote] = useState('');
  const [uploadingMaintPhoto, setUploadingMaintPhoto] = useState(false);
  const [maintPhoto, setMaintPhoto] = useState<{
    documentId: string;
    fileName: string;
  } | null>(null);

  if (!activeAction) {
    return null;
  }

  async function copyToClipboard(key: string, value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setFeedback({ type: 'error', message: 'Clipboard copy is unavailable in this browser.' });
    }
  }

  async function saveIntakePatch(payload: Record<string, unknown>): Promise<void> {
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/bookings/${encodeURIComponent(booking.reservationCode)}/intake`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders,
          },
          body: JSON.stringify(payload),
        }
      );

      const json = (await response.json()) as {
        error?: { message?: string; details?: { issues?: Array<{ message: string }> } };
      };

      if (!response.ok) {
        const issueMsg = json.error?.details?.issues?.[0]?.message;
        throw new Error(issueMsg || json.error?.message || 'Unable to save details.');
      }

      await onRefreshStay();
      setFeedback({ type: 'success', message: t.saved });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Unable to save details.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleIdFileUpload(
    event: React.ChangeEvent<HTMLInputElement>
  ): Promise<void> {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setUploadingId(true);
    setFeedback(null);
    try {
      const ocrFormData = new FormData();
      ocrFormData.append('file', file);
      ocrFormData.append('language', language);
      ocrFormData.append('autoRegister', 'false');

      const ocrResponse = await fetch(
        `/api/bookings/${encodeURIComponent(booking.id)}/documents/ocr`,
        {
          method: 'POST',
          headers: authHeaders,
          body: ocrFormData,
        }
      );

      const ocrJson = (await ocrResponse.json()) as {
        accepted?: boolean;
        status?: OcrStatus;
        confidence_score?: number;
        flags?: string[];
        reuploadGuidance?: string | null;
        ocr?: {
          full_name: string;
          document_type: DocumentType;
          document_number: string;
          nationality: string;
          date_of_birth: string;
          expiry_date: string;
          confidence_score: number;
        } | null;
        document?: {
          storagePath: string;
          mimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
          sha256: string;
        };
        error?: { code?: string; message?: string };
      };

      // If OCR provider is configured and ran, handle strict pass/reject gate
      if (ocrResponse.status !== 503 || ocrJson.error?.code !== 'OCR_PROVIDER_NOT_CONFIGURED') {
        if (ocrJson.document) {
          setUploadedDoc({
            storagePath: ocrJson.document.storagePath,
            mimeType: ocrJson.document.mimeType,
            sha256: ocrJson.document.sha256,
            fileName: file.name,
            ocrStatus: ocrJson.status ?? 'needs_reupload',
            ocrConfidence: ocrJson.confidence_score ?? null,
            ocrFlags: ocrJson.flags ?? [],
          });
        }

        if (ocrJson.ocr) {
          setFullName(ocrJson.ocr.full_name);
          setDocType(ocrJson.ocr.document_type);
          setDocNumber(ocrJson.ocr.document_number);
          setNationality(ocrJson.ocr.nationality);
          setDateOfBirth(ocrJson.ocr.date_of_birth);
          setExpiryDate(ocrJson.ocr.expiry_date);
        }

        if (!ocrResponse.ok || !ocrJson.accepted) {
          setFeedback({
            type: 'error',
            message:
              ocrJson.reuploadGuidance ||
              ocrJson.error?.message ||
              'Document scan did not pass OCR verification. Please re-upload a clearer image.',
          });
          return;
        }

        setFeedback({ type: 'success', message: t.idGate.ocrVerifiedConfirmHint });
        return;
      }

      // Fallback when Vision OCR keys are not configured: store privately for manual guest entry
      const formData = new FormData();
      formData.append('file', file);
      formData.append('category', 'guest-id');

      const response = await fetch(
        `/api/bookings/${encodeURIComponent(booking.id)}/documents`,
        {
          method: 'POST',
          headers: authHeaders,
          body: formData,
        }
      );

      const json = (await response.json()) as {
        document?: {
          storagePath: string;
          mimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
          sha256: string;
        };
        error?: { message?: string };
      };

      if (!response.ok || !json.document) {
        throw new Error(json.error?.message || 'Failed to upload ID document.');
      }

      setUploadedDoc({
        storagePath: json.document.storagePath,
        mimeType: json.document.mimeType,
        sha256: json.document.sha256,
        fileName: file.name,
        ocrStatus: 'manual_review',
        ocrConfidence: null,
        ocrFlags: [],
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Upload failed.',
      });
    } finally {
      setUploadingId(false);
    }
  }

  async function handleRegisterGuest(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!uploadedDoc) {
      setFeedback({
        type: 'error',
        message: 'Please upload a Passport or Emirates ID scan first.',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/bookings/${encodeURIComponent(booking.reservationCode)}/guests`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders,
          },
          body: JSON.stringify({
            fullName,
            documentType: docType,
            documentNumber: docNumber,
            nationality,
            dateOfBirth,
            expiryDate,
            documentStoragePath: uploadedDoc.storagePath,
            documentMimeType: uploadedDoc.mimeType,
            documentSha256: uploadedDoc.sha256,
            ocrConfidence: uploadedDoc.ocrConfidence,
            ocrStatus: uploadedDoc.ocrStatus,
            ocrFlags: uploadedDoc.ocrFlags,
          }),
        }
      );

      const json = (await response.json()) as {
        error?: { message?: string; details?: { issues?: Array<{ message: string }> } };
      };

      if (!response.ok) {
        const issueMsg = json.error?.details?.issues?.[0]?.message;
        throw new Error(issueMsg || json.error?.message || 'Guest registration failed.');
      }

      setUploadedDoc(null);
      setFullName('');
      setDocNumber('');
      setNationality('');
      setDateOfBirth('');
      setExpiryDate('');
      await onRefreshStay();
      setFeedback({ type: 'success', message: t.saved });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Guest registration failed.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleMaintenancePhotoUpload(
    event: React.ChangeEvent<HTMLInputElement>
  ): Promise<void> {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setUploadingMaintPhoto(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('category', 'maintenance');

      const response = await fetch(
        `/api/bookings/${encodeURIComponent(booking.id)}/documents`,
        {
          method: 'POST',
          headers: authHeaders,
          body: formData,
        }
      );

      const json = (await response.json()) as {
        documentId?: string;
        error?: { message?: string };
      };

      if (!response.ok || !json.documentId) {
        throw new Error(json.error?.message || 'Unable to upload photo.');
      }

      setMaintPhoto({
        documentId: json.documentId,
        fileName: file.name,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Photo upload failed.',
      });
    } finally {
      setUploadingMaintPhoto(false);
    }
  }

  async function handleSubmitMaintenance(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/bookings/${encodeURIComponent(booking.id)}/maintenance`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders,
          },
          body: JSON.stringify({
            category: maintCategory,
            priority: maintPriority,
            description: maintDescription,
            allowEntryWhenAbsent: maintAllowEntry,
            preferredContactNote: maintContactNote.trim() || null,
            attachmentDocumentId: maintPhoto?.documentId ?? null,
            attachmentFileName: maintPhoto?.fileName ?? null,
            language,
          }),
        }
      );

      const json = (await response.json()) as {
        ticket?: { ticketNumber: string };
        error?: { message?: string; details?: { issues?: Array<{ message: string }> } };
      };

      if (!response.ok || !json.ticket) {
        const issueMsg = json.error?.details?.issues?.[0]?.message;
        throw new Error(
          issueMsg || json.error?.message || 'Unable to submit maintenance request.'
        );
      }

      setMaintDescription('');
      setMaintContactNote('');
      setMaintAllowEntry(false);
      setMaintPhoto(null);
      await onRefreshStay();
      setFeedback({
        type: 'success',
        message: `${t.modals.maintenance.submittedSuccess} (${json.ticket.ticketNumber})`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'Unable to submit maintenance request.',
      });
    } finally {
      setSaving(false);
    }
  }

  function renderHeaderTitle(): string {
    switch (activeAction) {
      case 'checkin':
        return t.modals.checkin.title;
      case 'idRegistration':
        return t.modals.idRegistration.title;
      case 'keyless':
        return t.modals.keyless.title;
      case 'wifi':
        return t.modals.wifi.title;
      case 'parking':
        return t.modals.parking.title;
      case 'facilities':
        return t.modals.facilities.title;
      case 'houseRules':
        return t.modals.houseRules.title;
      case 'localTips':
        return t.modals.localTips.title;
      case 'checkout':
        return t.modals.checkout.title;
      case 'maintenance':
        return t.modals.maintenance.title;
      default:
        return '';
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1F1A14]/45 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={renderHeaderTitle()}
    >
      <div className="flex max-h-[88vh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-3xl border border-[#E9DEC9] bg-[#FBF8F3] shadow-2xl sm:rounded-3xl md:max-w-[560px] lg:max-w-[620px]">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#E9DEC9] bg-white/90 px-5 py-4">
          <h2 className="text-start text-base font-bold text-[#1F1A14]">
            {renderHeaderTitle()}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FBF8F3] text-[#665B4C] transition hover:bg-[#F6ECCE] hover:text-[#1F1A14]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-start">
          {feedback && (
            <div
              className={`flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-medium ${
                feedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {/* HARD GATE FOR ALL APARTMENT / PROPERTY MODALS BEFORE ID IS RECEIVED */}
          {activeAction !== 'idRegistration' && !propertyDetailsUnlocked && (
            <div className="space-y-4 rounded-2xl border border-[#DFC06C] bg-gradient-to-b from-[#FFFDF8] to-[#F7EED8] p-5 text-center shadow-xs">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1F1A14] text-[#F5DC92] shadow-sm">
                <Lock className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#DFC06C] bg-white px-3 py-0.5 text-[11px] font-bold text-[#7A5907]">
                  {t.idGate.stepBadge} · {intake.completedGuestCount}/
                  {intake.requiredGuestCount}
                </span>
                <h3 className="font-serif text-base font-bold text-[#1F1A14]">
                  {t.idGate.modalLockedTitle}
                </h3>
                <p className="text-xs leading-relaxed text-[#5A4D3F]">
                  {t.idGate.modalLockedBody}
                </p>
              </div>
              <p className="rounded-xl border border-[#E9DEC9] bg-white/85 px-3 py-2 text-[11px] text-[#5B4D38]">
                {t.stayMeta.privateEncryptedNote}
              </p>
              <button
                type="button"
                onClick={() => onSelectAction('idRegistration')}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] px-4 py-3 text-xs font-semibold text-white shadow-sm shadow-[#B8860B]/25 transition hover:brightness-105"
              >
                <IdCard className="h-4 w-4" aria-hidden="true" />
                <span>{t.idGate.ctaButton}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* 1. CHECK-IN INFORMATION (Unlocked only after ID registration) */}
          {activeAction === 'checkin' && propertyDetailsUnlocked && (
            <>
              <div className="rounded-2xl border border-[#E9DEC9] bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#8C6D1F]">
                  {t.modals.checkin.addressLabel}
                </p>
                <p className="mt-1 text-sm font-bold text-[#1F1A14]">{unit.name}</p>
                <p className="text-xs text-[#665B4C]">{unit.address}</p>
                <p className="mt-2 text-xs text-[#1F1A14]">
                  <span className="font-semibold">{t.modals.checkin.standardCheckin}:</span>{' '}
                  {unit.checkInTime}
                </p>
                {unit.googleMapsUrl && (
                  <a
                    href={unit.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#F6ECCE] px-3 py-2 text-xs font-semibold text-[#7A5907] transition hover:bg-[#EEDEA8]"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{t.openMaps}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveIntakePatch({ estimatedArrivalTime: arrivalTime });
                }}
                className="rounded-2xl border border-[#E9DEC9] bg-white p-4 space-y-3"
              >
                <label className="block text-xs font-semibold text-[#1F1A14]">
                  {t.modals.checkin.arrivalTimeLabel}
                </label>
                <input
                  type="time"
                  required
                  value={arrivalTime}
                  onChange={(e) => setArrivalTime(e.target.value)}
                  className="block w-full min-w-0 max-w-full appearance-none box-border rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3.5 py-2.5 text-sm font-medium text-[#1F1A14] focus:border-[#B8860B] focus:outline-none"
                />
                <p className="text-[11px] text-[#665B4C]">{t.modals.checkin.arrivalHint}</p>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] py-2.5 text-xs font-semibold text-white shadow-sm transition hover:brightness-105 disabled:opacity-60"
                >
                  {saving ? t.saving : t.save}
                </button>
              </form>

              <div className="rounded-2xl border border-[#E9DEC9] bg-white p-4">
                <p className="text-xs font-bold text-[#1F1A14]">
                  {t.modals.checkin.stepsTitle}
                </p>
                <ol className="mt-2.5 space-y-2 text-xs leading-relaxed text-[#4E4438]">
                  {t.modals.checkin.steps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F6ECCE] text-[10px] font-bold text-[#8C6D1F]">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </>
          )}

          {/* 2. STEP 1: ID REGISTRATION & INTAKE */}
          {activeAction === 'idRegistration' && (
            <>
              <div className="rounded-2xl border border-[#DFC98E] bg-[#F6ECCE]/55 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1F1A14]">
                    {intake.isIdRegistrationComplete
                      ? t.statusLabels[booking.status]
                      : t.idGate.stepBadge}
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#8C6D1F]">
                    {intake.completedGuestCount}/{intake.requiredGuestCount}{' '}
                    {t.stayMeta.guestsRegistered}
                  </span>
                </div>
                <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#5B4D38]">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[#B8860B]" />
                  <span>{t.stayMeta.privateEncryptedNote}</span>
                </p>
              </div>

              {intake.isIdRegistrationComplete && (
                <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-900">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    {intake.isComplete
                      ? t.modals.idRegistration.readyBanner
                      : t.idGate.unlockedBanner}
                  </span>
                </div>
              )}

              {/* Registered Guests List */}
              {guests.length > 0 && (
                <div className="rounded-2xl border border-[#E9DEC9] bg-white p-4">
                  <p className="text-xs font-bold text-[#1F1A14]">
                    {t.modals.idRegistration.registeredGuestsTitle} ({guests.length}/
                    {booking.numGuests})
                  </p>
                  <div className="mt-2.5 space-y-2">
                    {guests.map((guest) => (
                      <div
                        key={guest.id}
                        className="flex items-center justify-between rounded-xl border border-[#EFE6D6] bg-[#FBF8F3] px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#1F1A14]">{guest.fullName}</p>
                          <p className="text-[11px] text-[#665B4C]">
                            {guest.documentType === 'passport'
                              ? t.modals.idRegistration.passport
                              : t.modals.idRegistration.emiratesId}{' '}
                            · {guest.documentNumberMasked} · {guest.nationality}
                          </p>
                        </div>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                          {guest.ocrStatus}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* VERY FIRST ACTION: Add Guest Passport / Emirates ID Form */}
              {guests.length < booking.numGuests ? (
                <form
                  onSubmit={handleRegisterGuest}
                  className="space-y-3 rounded-2xl border border-[#DFC06C] bg-white p-4 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#1F1A14]">
                      {t.modals.idRegistration.addGuestTitle} ({guests.length + 1}/
                      {booking.numGuests})
                    </p>
                    <span className="rounded-full bg-[#FEF6DF] px-2 py-0.5 text-[10px] font-bold text-[#7A5907]">
                      {t.idGate.stepPill}
                    </span>
                  </div>

                  <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#C59B27] bg-[#FBF8F3] px-4 py-4 text-center transition hover:bg-[#F6ECCE]/40">
                    {uploadingId ? (
                      <Loader2 className="h-5 w-5 animate-spin text-[#B8860B]" />
                    ) : (
                      <Upload className="h-5 w-5 text-[#B8860B]" />
                    )}
                    <span className="text-xs font-semibold text-[#1F1A14]">
                      {uploadedDoc
                        ? uploadedDoc.fileName
                        : t.modals.idRegistration.uploadLabel}
                    </span>
                    <span className="text-[10.5px] text-[#665B4C]">
                      {t.modals.idRegistration.uploadHint}
                    </span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                      onChange={handleIdFileUpload}
                      className="hidden"
                    />
                  </label>

                  <div className="grid grid-cols-1 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#1F1A14]">
                        {t.modals.idRegistration.fullNameLabel}
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-xs text-[#1F1A14] focus:border-[#B8860B] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#1F1A14]">
                          {t.modals.idRegistration.docTypeLabel}
                        </label>
                        <select
                          value={docType}
                          onChange={(e) => setDocType(e.target.value as DocumentType)}
                          className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-2.5 py-2 text-xs text-[#1F1A14] focus:border-[#B8860B] focus:outline-none"
                        >
                          <option value="passport">
                            {t.modals.idRegistration.passport}
                          </option>
                          <option value="emirates_id">
                            {t.modals.idRegistration.emiratesId}
                          </option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#1F1A14]">
                          {t.modals.idRegistration.docNumberLabel}
                        </label>
                        <input
                          type="text"
                          required
                          dir="ltr"
                          value={docNumber}
                          onChange={(e) => setDocNumber(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-start text-xs text-[#1F1A14] focus:border-[#B8860B] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[#1F1A14]">
                        {t.modals.idRegistration.nationalityLabel}
                      </label>
                      <input
                        type="text"
                        required
                        value={nationality}
                        onChange={(e) => setNationality(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-xs text-[#1F1A14] focus:border-[#B8860B] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="min-w-0 overflow-hidden">
                        <label className="block text-[11px] font-semibold text-[#1F1A14]">
                          {t.modals.idRegistration.dobLabel}
                        </label>
                        <input
                          type="date"
                          required
                          value={dateOfBirth}
                          onChange={(e) => setDateOfBirth(e.target.value)}
                          className="mt-1 block w-full min-w-0 max-w-full appearance-none box-border rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-2.5 py-2 text-xs text-[#1F1A14] focus:border-[#B8860B] focus:outline-none"
                        />
                      </div>
                      <div className="min-w-0 overflow-hidden">
                        <label className="block text-[11px] font-semibold text-[#1F1A14]">
                          {t.modals.idRegistration.expiryLabel}
                        </label>
                        <input
                          type="date"
                          required
                          value={expiryDate}
                          onChange={(e) => setExpiryDate(e.target.value)}
                          className="mt-1 block w-full min-w-0 max-w-full appearance-none box-border rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-2.5 py-2 text-xs text-[#1F1A14] focus:border-[#B8860B] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={saving || uploadingId}
                    className="w-full rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] py-2.5 text-xs font-semibold text-white shadow-sm transition hover:brightness-105 disabled:opacity-60"
                  >
                    {saving ? t.saving : t.modals.idRegistration.submitGuestButton}
                  </button>
                </form>
              ) : (
                <p className="text-center text-xs font-semibold text-emerald-800">
                  {t.modals.idRegistration.allGuestsRegistered}
                </p>
              )}

              {/* Pre-arrival core intake fields (Email for Keyless, Arrival Time, Parking) */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveIntakePatch({
                    estimatedArrivalTime: arrivalTime,
                    guestEmail,
                    parkingRequired,
                    parkingNotes: parkingRequired ? parkingNotes : null,
                  });
                }}
                className="space-y-3 rounded-2xl border border-[#E9DEC9] bg-white p-4"
              >
                <div>
                  <label className="block text-xs font-semibold text-[#1F1A14]">
                    {t.modals.idRegistration.emailLabel}
                  </label>
                  <input
                    type="email"
                    required
                    dir="ltr"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder={t.modals.idRegistration.emailPlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-start text-sm text-[#1F1A14] focus:border-[#B8860B] focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-[#665B4C]">
                    {t.modals.idRegistration.emailHint}
                  </p>
                </div>

                <div className="min-w-0 overflow-hidden">
                  <label className="block text-xs font-semibold text-[#1F1A14]">
                    {t.modals.idRegistration.arrivalLabel}
                  </label>
                  <input
                    type="time"
                    required
                    value={arrivalTime}
                    onChange={(e) => setArrivalTime(e.target.value)}
                    className="mt-1 block w-full min-w-0 max-w-full appearance-none box-border rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm text-[#1F1A14] focus:border-[#B8860B] focus:outline-none"
                  />
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#1F1A14]">
                    {t.modals.idRegistration.parkingLabel}
                  </span>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    {[true, false].map((val) => (
                      <button
                        key={String(val)}
                        type="button"
                        onClick={() => setParkingRequired(val)}
                        className={`rounded-xl border py-2 text-xs font-semibold transition ${
                          parkingRequired === val
                            ? 'border-[#B8860B] bg-[#F6ECCE] text-[#1F1A14]'
                            : 'border-[#E9DEC9] bg-[#FBF8F3] text-[#665B4C]'
                        }`}
                      >
                        {val ? t.yes : t.no}
                      </button>
                    ))}
                  </div>
                </div>

                {parkingRequired && (
                  <div>
                    <label className="block text-xs font-semibold text-[#1F1A14]">
                      {t.modals.idRegistration.parkingNotesLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={parkingNotes}
                      onChange={(e) => setParkingNotes(e.target.value)}
                      placeholder={t.modals.idRegistration.parkingNotesPlaceholder}
                      className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm text-[#1F1A14] focus:border-[#B8860B] focus:outline-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] py-2.5 text-xs font-semibold text-white shadow-sm transition hover:brightness-105 disabled:opacity-60"
                >
                  {saving ? t.saving : t.modals.idRegistration.saveIntakeButton}
                </button>
              </form>

              {!intake.isComplete && (
                <div className="rounded-2xl border border-[#E9DEC9] bg-white p-3.5">
                  <p className="text-xs font-bold text-[#1F1A14]">
                    {t.modals.idRegistration.missingChecklistTitle}
                  </p>
                  <ul className="mt-2 space-y-1 text-[11.5px] text-[#665B4C]">
                    {intake.missingFields.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="text-[#B8860B]">•</span>
                        <span>{item.message}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {/* 3. ACCESS KEYLESS APP */}
          {activeAction === 'keyless' && propertyDetailsUnlocked && (
            <>
              <p className="text-xs text-[#665B4C]">{t.modals.keyless.subtitle}</p>
              <div className="grid grid-cols-1 gap-2">
                <a
                  href={unit.keylessIosUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-2xl bg-[#1F1A14] px-4 py-3 text-xs font-semibold text-white transition hover:brightness-110"
                >
                  <span>{t.modals.keyless.iosButton}</span>
                  <ExternalLink className="h-4 w-4 text-[#C59B27]" />
                </a>
                <a
                  href={unit.keylessAndroidUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-2xl border border-[#C59B27] bg-white px-4 py-3 text-xs font-semibold text-[#1F1A14] transition hover:bg-[#F6ECCE]/50"
                >
                  <span>{t.modals.keyless.androidButton}</span>
                  <ExternalLink className="h-4 w-4 text-[#B8860B]" />
                </a>
              </div>

              <div className="rounded-2xl border border-[#E9DEC9] bg-white p-4">
                <p className="text-[11px] font-semibold text-[#8C6D1F]">
                  {t.modals.keyless.bookingEmailLabel}
                </p>
                {booking.guestEmail ? (
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span dir="ltr" className="truncate font-mono text-xs font-semibold text-[#1F1A14]">
                      {booking.guestEmail}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard('keyless-email', booking.guestEmail!)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#F6ECCE] px-2.5 py-1 text-[11px] font-semibold text-[#7A5907]"
                    >
                      {copiedKey === 'keyless-email' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedKey === 'keyless-email' ? t.copied : t.copy}</span>
                    </button>
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-[#665B4C]">{t.modals.keyless.noEmailYet}</p>
                )}
              </div>

              <div className="rounded-2xl border border-[#E9DEC9] bg-white p-4">
                <p className="text-xs font-bold text-[#1F1A14]">{t.modals.keyless.stepsTitle}</p>
                <ol className="mt-2.5 space-y-2 text-xs text-[#4E4438]">
                  {t.modals.keyless.steps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F6ECCE] text-[10px] font-bold text-[#8C6D1F]">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  void onAskConcierge(t.modals.keyless.troubleshootPrompt);
                }}
                className="w-full rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] py-2.5 text-xs font-semibold text-white shadow-sm"
              >
                {t.modals.keyless.troubleshootButton}
              </button>
            </>
          )}

          {/* 4. WI-FI & CONNECTIVITY (1-TAP COPY) */}
          {activeAction === 'wifi' && propertyDetailsUnlocked && (
            <>
              <div className="space-y-3 rounded-2xl border border-[#E9DEC9] bg-white p-4">
                <div className="flex items-center justify-between gap-3 rounded-xl bg-[#FBF8F3] p-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#8C6D1F]">
                      {t.modals.wifi.networkLabel}
                    </p>
                    <p dir="ltr" className="truncate font-mono text-sm font-bold text-[#1F1A14]">
                      {unit.wifiSsid ?? '—'}
                    </p>
                  </div>
                  {unit.wifiSsid && (
                    <button
                      type="button"
                      onClick={() => copyToClipboard('ssid', unit.wifiSsid!)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#F6ECCE] px-3 py-2 text-xs font-semibold text-[#7A5907] transition hover:bg-[#EEDEA8]"
                    >
                      {copiedKey === 'ssid' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedKey === 'ssid' ? t.copied : t.copy}</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl bg-[#FBF8F3] p-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#8C6D1F]">
                      {t.modals.wifi.passwordLabel}
                    </p>
                    <p dir="ltr" className="truncate font-mono text-sm font-bold text-[#1F1A14]">
                      {unit.wifiPassword ?? '—'}
                    </p>
                  </div>
                  {unit.wifiPassword && (
                    <button
                      type="button"
                      onClick={() => copyToClipboard('password', unit.wifiPassword!)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:brightness-105"
                    >
                      {copiedKey === 'password' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedKey === 'password' ? t.copied : t.copy}</span>
                    </button>
                  )}
                </div>

                <p className="text-[11.5px] text-[#665B4C]">{t.modals.wifi.helperNote}</p>
              </div>
            </>
          )}

          {/* 5. PARKING */}
          {activeAction === 'parking' && propertyDetailsUnlocked && (
            <>
              {(unit.parkingLevel || unit.parkingBay) && (
                <div className="rounded-2xl border border-[#DFC98E] bg-[#F6ECCE]/55 p-4">
                  <p className="text-[11px] font-semibold text-[#8C6D1F]">
                    {t.modals.parking.assignedSlot}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-[#1F1A14]">
                    {[unit.parkingLevel, unit.parkingBay].filter(Boolean).join(' · ')}
                  </p>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveIntakePatch({
                    parkingRequired,
                    parkingNotes: parkingRequired ? parkingNotes : null,
                  });
                }}
                className="space-y-3 rounded-2xl border border-[#E9DEC9] bg-white p-4"
              >
                <p className="text-xs font-semibold text-[#1F1A14]">
                  {t.modals.parking.needParkingQuestion}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[true, false].map((val) => (
                    <button
                      key={String(val)}
                      type="button"
                      onClick={() => setParkingRequired(val)}
                      className={`rounded-xl border py-2.5 text-xs font-semibold transition ${
                        parkingRequired === val
                          ? 'border-[#B8860B] bg-[#F6ECCE] text-[#1F1A14]'
                          : 'border-[#E9DEC9] bg-[#FBF8F3] text-[#665B4C]'
                      }`}
                    >
                      {val ? t.yes : t.no}
                    </button>
                  ))}
                </div>

                {parkingRequired && (
                  <div>
                    <label className="block text-xs font-semibold text-[#1F1A14]">
                      {t.modals.parking.bayLevelNotesLabel}
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={parkingNotes}
                      onChange={(e) => setParkingNotes(e.target.value)}
                      placeholder={t.modals.parking.bayLevelNotesPlaceholder}
                      className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-xs text-[#1F1A14] focus:border-[#B8860B] focus:outline-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] py-2.5 text-xs font-semibold text-white shadow-sm disabled:opacity-60"
                >
                  {saving ? t.saving : t.modals.parking.saveParkingButton}
                </button>
              </form>

              {unit.parkingInstructions && (
                <div className="rounded-2xl border border-[#E9DEC9] bg-white p-4">
                  <p className="text-xs font-bold text-[#1F1A14]">
                    {t.modals.parking.instructionsTitle}
                  </p>
                  <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[#4E4438]">
                    {unit.parkingInstructions}
                  </p>
                </div>
              )}
            </>
          )}

          {/* 6. BUILDING FACILITIES */}
          {activeAction === 'facilities' && propertyDetailsUnlocked && (
            <div className="space-y-2.5">
              {Object.entries(unit.facilitiesInfo).map(([key, item]) => {
                if (!item) return null;
                return (
                  <div
                    key={key}
                    className="rounded-2xl border border-[#E9DEC9] bg-white p-4"
                  >
                    <h3 className="text-sm font-bold text-[#1F1A14]">{item.name}</h3>
                    <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] font-medium text-[#8C6D1F]">
                      <span className="rounded-full bg-[#F6ECCE] px-2.5 py-0.5">
                        {t.modals.facilities.floorLabel}: {item.floor}
                      </span>
                      <span className="rounded-full bg-[#FBF8F3] border border-[#E9DEC9] px-2.5 py-0.5 text-[#4E4438]">
                        {t.modals.facilities.hoursLabel}: {item.hours}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#5A4D3F]">
                      {item.rules}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* 7. HOUSE RULES */}
          {activeAction === 'houseRules' && propertyDetailsUnlocked && (
            <>
              <div className="grid grid-cols-2 gap-2">
                {unit.detUnitCode && (
                  <div className="rounded-2xl border border-[#E9DEC9] bg-white p-3">
                    <p className="text-[10.5px] font-semibold text-[#8C6D1F]">
                      {t.modals.houseRules.detCodeLabel}
                    </p>
                    <p dir="ltr" className="mt-0.5 font-mono text-xs font-bold text-[#1F1A14]">
                      {unit.detUnitCode}
                    </p>
                  </div>
                )}
                {unit.securityDepositAed !== null && (
                  <div className="rounded-2xl border border-[#E9DEC9] bg-white p-3">
                    <p className="text-[10.5px] font-semibold text-[#8C6D1F]">
                      {t.modals.houseRules.depositLabel}
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-[#1F1A14]">
                      AED {unit.securityDepositAed.toLocaleString()}
                    </p>
                  </div>
                )}
              </div>
              <div className="rounded-2xl border border-[#E9DEC9] bg-white p-4">
                <p className="whitespace-pre-line text-xs leading-relaxed text-[#3E352A]">
                  {unit.houseRules ?? 'Standard Dubai Holiday Home regulations apply.'}
                </p>
              </div>
            </>
          )}

          {/* 8. LOCAL TIPS IN DUBAI */}
          {activeAction === 'localTips' && propertyDetailsUnlocked && (
            <>
              <p className="text-xs text-[#665B4C]">{t.modals.localTips.subtitle}</p>
              <div className="space-y-2.5">
                {unit.localTips.map((tip, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border border-[#E9DEC9] bg-white p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[#F6ECCE] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#7A5907]">
                        {tip.category}
                      </span>
                      <span className="text-[11px] font-medium text-[#665B4C]">
                        {tip.distance}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-bold text-[#1F1A14]">{tip.name}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#5A4D3F]">{tip.note}</p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        void onAskConcierge(`Tell me more about ${tip.name} near ${unit.name}.`);
                      }}
                      className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#B8860B] hover:underline"
                    >
                      <span>{t.askConcierge}</span>
                      <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* 9. CHECK-OUT INSTRUCTIONS */}
          {activeAction === 'checkout' && propertyDetailsUnlocked && (
            <>
              <div className="rounded-2xl border border-[#DFC98E] bg-[#F6ECCE]/55 p-4">
                <p className="text-[11px] font-semibold text-[#8C6D1F]">
                  {t.modals.checkout.checkoutByLabel}
                </p>
                <p className="mt-0.5 text-lg font-bold text-[#1F1A14]">
                  {unit.checkOutTime} ({booking.checkOutDate})
                </p>
              </div>

              <div className="rounded-2xl border border-[#E9DEC9] bg-white p-4">
                <p className="text-xs font-bold text-[#1F1A14]">
                  {t.modals.checkout.checklistTitle}
                </p>
                <div className="mt-2.5 space-y-2">
                  {t.modals.checkout.checklistItems.map((item, idx) => {
                    const checked = Boolean(checkedCheckoutItems[idx]);
                    return (
                      <label
                        key={idx}
                        className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-[#FBF8F3] px-3 py-2 text-xs text-[#1F1A14]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setCheckedCheckoutItems((prev) => ({
                              ...prev,
                              [idx]: !prev[idx],
                            }))
                          }
                          className="mt-0.5 h-4 w-4 accent-[#B8860B]"
                        />
                        <span className={checked ? 'line-through text-[#8E816F]' : ''}>
                          {item}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {unit.checkoutInstructions && (
                <div className="rounded-2xl border border-[#E9DEC9] bg-white p-4">
                  <p className="whitespace-pre-line text-xs leading-relaxed text-[#3E352A]">
                    {unit.checkoutInstructions}
                  </p>
                </div>
              )}
            </>
          )}

          {/* 10. MAINTENANCE REQUEST (Routed directly to Maintenance Department) */}
          {activeAction === 'maintenance' && propertyDetailsUnlocked && (
            <>
              <div className="rounded-2xl border border-[#DFC98E] bg-[#F6ECCE]/55 p-3.5">
                <div className="flex items-center gap-2">
                  <Wrench className="h-4 w-4 shrink-0 text-[#B8860B]" aria-hidden="true" />
                  <p className="text-xs font-bold text-[#1F1A14]">{unit.name}</p>
                </div>
                <p className="mt-1 text-[11.5px] text-[#5B4D38]">
                  {t.modals.maintenance.subtitle}
                </p>
              </div>

              <form
                onSubmit={handleSubmitMaintenance}
                className="space-y-3.5 rounded-2xl border border-[#E9DEC9] bg-white p-4"
              >
                <div>
                  <label className="block text-xs font-semibold text-[#1F1A14]">
                    {t.modals.maintenance.categoryLabel}
                  </label>
                  <select
                    value={maintCategory}
                    onChange={(e) =>
                      setMaintCategory(e.target.value as MaintenanceCategory)
                    }
                    className="mt-1 block w-full min-w-0 rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2.5 text-xs font-medium text-[#1F1A14] focus:border-[#B8860B] focus:outline-none"
                  >
                    {MAINTENANCE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {t.modals.maintenance.categories[cat]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#1F1A14]">
                    {t.modals.maintenance.priorityLabel}
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {MAINTENANCE_PRIORITIES.map((prio) => (
                      <button
                        key={prio}
                        type="button"
                        onClick={() => setMaintPriority(prio)}
                        className={`rounded-xl border py-2 text-xs font-semibold transition ${
                          maintPriority === prio
                            ? prio === 'urgent'
                              ? 'border-red-400 bg-red-50 text-red-900'
                              : 'border-[#B8860B] bg-[#F6ECCE] text-[#1F1A14]'
                            : 'border-[#E9DEC9] bg-[#FBF8F3] text-[#665B4C]'
                        }`}
                      >
                        {t.modals.maintenance.priorities[prio]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1F1A14]">
                    {t.modals.maintenance.descriptionLabel}
                  </label>
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    value={maintDescription}
                    onChange={(e) => setMaintDescription(e.target.value)}
                    placeholder={t.modals.maintenance.descriptionPlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-xs text-[#1F1A14] focus:border-[#B8860B] focus:outline-none"
                  />
                </div>

                <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#C59B27] bg-[#FBF8F3] px-3.5 py-3 text-center transition hover:bg-[#F6ECCE]/40">
                  {uploadingMaintPhoto ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#B8860B]" />
                  ) : (
                    <Upload className="h-4 w-4 text-[#B8860B]" />
                  )}
                  <span className="text-xs font-semibold text-[#1F1A14]">
                    {maintPhoto
                      ? maintPhoto.fileName
                      : t.modals.maintenance.photoLabel}
                  </span>
                  <span className="text-[10.5px] text-[#665B4C]">
                    {t.modals.maintenance.photoHint}
                  </span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                    onChange={handleMaintenancePhotoUpload}
                    className="hidden"
                  />
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-[#FBF8F3] px-3 py-2.5 text-xs text-[#1F1A14]">
                  <input
                    type="checkbox"
                    checked={maintAllowEntry}
                    onChange={(e) => setMaintAllowEntry(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#B8860B]"
                  />
                  <span>{t.modals.maintenance.allowEntryLabel}</span>
                </label>

                <div>
                  <label className="block text-xs font-semibold text-[#1F1A14]">
                    {t.modals.maintenance.contactNoteLabel}
                  </label>
                  <input
                    type="text"
                    value={maintContactNote}
                    onChange={(e) => setMaintContactNote(e.target.value)}
                    placeholder={t.modals.maintenance.contactNotePlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-xs text-[#1F1A14] focus:border-[#B8860B] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving || uploadingMaintPhoto || maintDescription.trim().length < 5}
                  className="w-full rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] py-2.5 text-xs font-semibold text-white shadow-sm transition hover:brightness-105 disabled:opacity-60"
                >
                  {saving
                    ? t.modals.maintenance.submittingButton
                    : t.modals.maintenance.submitButton}
                </button>
              </form>

              {/* Live Maintenance Tickets History for this Booking */}
              <div className="rounded-2xl border border-[#E9DEC9] bg-white p-4">
                <p className="text-xs font-bold text-[#1F1A14]">
                  {t.modals.maintenance.myRequestsTitle} (
                  {(stay.maintenanceRequests ?? []).length})
                </p>
                {(stay.maintenanceRequests ?? []).length === 0 ? (
                  <p className="mt-2 text-xs text-[#665B4C]">
                    {t.modals.maintenance.emptyRequests}
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-2.5">
                    {(stay.maintenanceRequests ?? []).map((req) => (
                      <div
                        key={req.id}
                        className="rounded-xl border border-[#EFE6D6] bg-[#FBF8F3] p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-[#1F1A14]">
                            {req.ticketNumber} ·{' '}
                            {t.modals.maintenance.categories[req.category]}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              req.status === 'resolved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : req.status === 'in_progress'
                                  ? 'bg-[#FEF3D6] text-[#8B6208]'
                                  : 'bg-[#F6ECCE] text-[#7A5907]'
                            }`}
                          >
                            {t.modals.maintenance.statuses[req.status]}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#4E4438]">
                          {req.description}
                        </p>
                        {req.staffNotes && (
                          <p className="mt-1.5 rounded-lg border border-[#E9DEC9] bg-white px-2.5 py-1.5 text-[11px] text-[#5A4D3F]">
                            {req.staffNotes}
                          </p>
                        )}
                        <p className="mt-1.5 text-[10.5px] font-medium text-[#8C6D1F]">
                          {t.modals.maintenance.departmentRoutedHint} ·{' '}
                          {t.modals.maintenance.priorities[req.priority]}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
