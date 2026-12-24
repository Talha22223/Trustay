'use client';

import Image from 'next/image';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  IdCard,
  Lock,
  MapPin,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChatComposer } from '@/components/concierge/ChatComposer';
import { ConciergeHeader } from '@/components/concierge/ConciergeHeader';
import {
  QuickActionGrid,
  type QuickActionId,
} from '@/components/concierge/QuickActionGrid';
import { QuickActionModals } from '@/components/concierge/QuickActionModals';
import { getDirection, TRANSLATIONS } from '@/lib/i18n/translations';
import type {
  Language,
  MessageAttachment,
  MessageRecord,
  StayBundle,
} from '@/types/domain';

interface StayConciergeAppProps {
  initialStay: StayBundle;
  initialMagicToken?: string | null;
}

function formatMessageTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function renderFormattedMessageText(content: string): React.ReactNode {
  const parts = content.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

export function StayConciergeApp({
  initialStay,
  initialMagicToken = null,
}: StayConciergeAppProps) {
  const [stay, setStay] = useState<StayBundle>(initialStay);
  const [language, setLanguage] = useState<Language>(initialStay.booking.preferredLang);
  const [updatingLang, setUpdatingLang] = useState(false);
  const [activeAction, setActiveAction] = useState<QuickActionId | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<MessageAttachment[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [streamingReply, setStreamingReply] = useState<string>('');
  const [bannerError, setBannerError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const dir = getDirection(language);
  const t = TRANSLATIONS[language];

  const authHeaders = useMemo<Record<string, string>>(() => {
    const headers: Record<string, string> = {};
    if (initialMagicToken) {
      headers['X-Stay-Token'] = initialMagicToken;
    }
    return headers;
  }, [initialMagicToken]);

  // Synchronize HTML root dir="rtl"/"ltr" and lang globally whenever language switches
  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = language;
  }, [dir, language]);

  // If arrived via QR ?token=..., exchange for HttpOnly session cookie & clean URL
  useEffect(() => {
    if (!initialMagicToken) {
      return;
    }

    const controller = new AbortController();
    void (async () => {
      try {
        const params = new URLSearchParams({
          code: stay.booking.reservationCode,
          token: initialMagicToken,
          lang: language,
        });
        await fetch(`/api/qr/resolve?${params.toString()}`, {
          method: 'GET',
          signal: controller.signal,
        });
        const cleanUrl = `/stay/${encodeURIComponent(stay.booking.reservationCode)}`;
        window.history.replaceState({}, '', cleanUrl);
      } catch {
        // Non-fatal: X-Stay-Token header remains valid during this page session
      }
    })();

    return () => controller.abort();
    // Only exchange once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (stay.messages.length > 0 || streamingReply) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [stay.messages.length, streamingReply]);

  const refreshStay = useCallback(async () => {
    const response = await fetch(
      `/api/bookings/${encodeURIComponent(stay.booking.reservationCode)}`,
      {
        method: 'GET',
        headers: authHeaders,
      }
    );
    if (!response.ok) {
      return;
    }
    const json = (await response.json()) as { stay?: StayBundle };
    if (json.stay) {
      setStay(json.stay);
    }
  }, [authHeaders, stay.booking.reservationCode]);

  async function handleSelectLanguage(nextLang: Language): Promise<void> {
    const prevLang = language;
    setLanguage(nextLang);
    setBannerError(null);
    setUpdatingLang(true);

    try {
      const response = await fetch(
        `/api/bookings/${encodeURIComponent(stay.booking.reservationCode)}/language`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders,
          },
          body: JSON.stringify({ preferredLang: nextLang }),
        }
      );

      if (!response.ok) {
        const err = (await response.json()) as { error?: { message?: string } };
        throw new Error(err.error?.message || 'Failed to persist language preference.');
      }

      setStay((prev) => ({
        ...prev,
        booking: { ...prev.booking, preferredLang: nextLang },
      }));
    } catch (error) {
      setLanguage(prevLang);
      setBannerError(
        error instanceof Error ? error.message : 'Unable to save language preference.'
      );
    } finally {
      setUpdatingLang(false);
    }
  }

  async function handleUploadAttachment(file: File): Promise<void> {
    setIsUploading(true);
    setBannerError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('category', 'chat-attachment');
      formData.append('runOcr', 'false');

      const response = await fetch(
        `/api/bookings/${encodeURIComponent(stay.booking.reservationCode)}/documents`,
        {
          method: 'POST',
          headers: authHeaders,
          body: formData,
        }
      );

      const json = (await response.json()) as {
        document?: {
          bucket: string;
          storagePath: string;
          mimeType: string;
          sizeBytes: number;
          sha256: string;
        };
        error?: { message?: string };
      };

      if (!response.ok || !json.document) {
        throw new Error(json.error?.message || 'Attachment upload failed.');
      }

      setPendingAttachments((prev) => [
        ...prev,
        {
          storageBucket: json.document!.bucket,
          storagePath: json.document!.storagePath,
          fileName: file.name,
          mimeType: json.document!.mimeType,
          sizeBytes: json.document!.sizeBytes,
          sha256: json.document!.sha256,
        },
      ]);
    } catch (error) {
      setBannerError(
        error instanceof Error ? error.message : 'Unable to upload attachment.'
      );
    } finally {
      setIsUploading(false);
    }
  }

  async function handleSendMessage(content: string): Promise<void> {
    setIsSending(true);
    setBannerError(null);
    setStreamingReply('');
    const attachmentsToSend = [...pendingAttachments];

    try {
      const response = await fetch(
        `/api/bookings/${encodeURIComponent(stay.booking.id)}/messages/stream`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
            ...authHeaders,
          },
          body: JSON.stringify({
            content,
            language,
            attachments: attachmentsToSend,
          }),
        }
      );

      if (!response.ok || !response.body) {
        const errJson = (await response.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        throw new Error(errJson.error?.message || 'Failed to stream concierge response.');
      }

      setPendingAttachments([]);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let currentEvent = 'message';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split('\n');
        sseBuffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) {
            currentEvent = 'message';
            continue;
          }
          if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim();
            continue;
          }
          if (!line.startsWith('data:')) {
            continue;
          }
          const payloadStr = line.slice(5).trim();
          if (!payloadStr) continue;

          try {
            const payload = JSON.parse(payloadStr) as Record<string, unknown>;
            if (currentEvent === 'meta' && payload.guestMessage) {
              const gm = payload.guestMessage as MessageRecord;
              setStay((prev) => ({
                ...prev,
                messages: [...prev.messages, gm],
              }));
            } else if (currentEvent === 'handoff') {
              const reasons = Array.isArray(payload.reasons)
                ? (payload.reasons as string[]).join(', ')
                : 'staff_takeover';
              setStay((prev) => ({
                ...prev,
                booking: {
                  ...prev.booking,
                  needsStaffTakeover: true,
                  handoffReason: reasons,
                },
              }));
            } else if (currentEvent === 'token' && typeof payload.delta === 'string') {
              setStreamingReply((prev) => prev + payload.delta);
            } else if (currentEvent === 'done' && payload.botMessage) {
              const bm = payload.botMessage as MessageRecord;
              setStreamingReply('');
              setStay((prev) => ({
                ...prev,
                messages: [...prev.messages, bm],
              }));
            } else if (currentEvent === 'error' && typeof payload.message === 'string') {
              setBannerError(payload.message);
            }
          } catch {
            // Ignore incomplete SSE chunks
          }
        }
      }
    } catch (error) {
      setStreamingReply('');
      setBannerError(error instanceof Error ? error.message : 'Failed to send message.');
    } finally {
      setIsSending(false);
    }
  }

  async function handleDownloadBookingPdf(documentId: string): Promise<void> {
    setBannerError(null);
    try {
      const response = await fetch(
        `/api/bookings/${encodeURIComponent(stay.booking.id)}/pdfs/${encodeURIComponent(
          documentId
        )}/signed-url`,
        {
          method: 'GET',
          headers: authHeaders,
        }
      );
      const json = (await response.json()) as {
        signedUrl?: string;
        error?: { message?: string };
      };
      if (!response.ok || !json.signedUrl) {
        throw new Error(json.error?.message || 'Unable to generate secure download link.');
      }
      window.open(json.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (error) {
      setBannerError(
        error instanceof Error ? error.message : 'Unable to download PDF document.'
      );
    }
  }

  const greetingTime = formatMessageTime(stay.booking.createdAt) || '10:24';

  // Calculate desktop intake progress percentage across the 4 required pre-arrival pillars
  const intakeChecksCompleted = useMemo(() => {
    const missingSet = new Set(stay.intake.missingFields.map((f) => f.field));
    let score = 0;
    if (!missingSet.has('estimated_arrival_time')) score += 1;
    if (!missingSet.has('parking_required') && !missingSet.has('parking_notes')) score += 1;
    if (!missingSet.has('guest_email')) score += 1;
    if (!missingSet.has('guests')) score += 1;
    return score;
  }, [stay.intake.missingFields]);

  const intakePercent = Math.round((intakeChecksCompleted / 4) * 100);
  const propertyDetailsUnlocked = Boolean(
    stay.propertyDetailsUnlocked && stay.intake.isIdRegistrationComplete
  );
  const openMaintenanceCount = (stay.maintenanceRequests ?? []).filter(
    (req) => req.status !== 'resolved'
  ).length;
  const activeSuggestedPrompts = propertyDetailsUnlocked
    ? t.desktop.suggestedPrompts
    : t.idGate.lockedSuggestedPrompts;

  return (
    <div
      dir={dir}
      lang={language}
      className="min-h-screen w-full bg-[#FBF8F3] sm:bg-[#EFE7DA] sm:py-6 lg:h-screen lg:overflow-hidden lg:p-0 2xl:p-4"
    >
      <div className="mx-auto flex min-h-screen w-full flex-col bg-[#FBF8F3] shadow-none sm:min-h-[820px] sm:max-w-[520px] sm:overflow-hidden sm:rounded-[34px] sm:border sm:border-[#E6D9C2] sm:shadow-[0_24px_70px_rgba(31,26,20,0.16)] md:max-w-[660px] lg:h-full lg:min-h-0 lg:max-w-none lg:rounded-none lg:border-0 lg:shadow-none 2xl:max-w-[1680px] 2xl:rounded-[28px] 2xl:border 2xl:border-[#E2D4BC] 2xl:shadow-[0_24px_70px_rgba(31,26,20,0.14)]">
        {/* Single Responsive Header: Full hero banner on mobile/tablet -> Sleek top bar on desktop */}
        <ConciergeHeader
          language={language}
          onSelectLanguage={handleSelectLanguage}
          isUpdatingLanguage={updatingLang}
          unitName={stay.unit.name}
          propertyDetailsUnlocked={propertyDetailsUnlocked}
          reservationCode={stay.booking.reservationCode}
          checkInDate={stay.booking.checkInDate}
          checkOutDate={stay.booking.checkOutDate}
          bookingStatus={stay.booking.status}
          completedGuests={stay.intake.completedGuestCount}
          requiredGuests={stay.intake.requiredGuestCount}
        />

        {/* Single-DOM Responsive Workspace:
            - Mobile/Tablet (< lg): `contents` flattens sidebar/chat wrappers so exact mobile order is preserved:
              Greeting (order-1) -> 3x3 QuickActionGrid (order-2) -> Chat Thread (order-3) -> Sticky ChatComposer (order-4)
            - Desktop (lg+): 2-pane split workspace (`grid-cols-12`):
              Start sidebar (Property Hero Card + 3x3 QuickActionGrid + Pre-Arrival Readiness)
              End workspace (Subheader + Scrollable Greeting & Conversation + Pinned ChatComposer) */}
        <main className="flex flex-1 flex-col gap-3 pb-0 lg:grid lg:min-h-0 lg:grid-cols-12 lg:gap-0 lg:overflow-hidden">
          {/* START SIDEBAR (Desktop) / Flattened via `contents` on Mobile */}
          <aside className="contents lg:col-span-5 lg:flex lg:min-h-0 lg:flex-col lg:gap-4 lg:overflow-y-auto lg:border-e lg:border-[#E9DEC9] lg:bg-[#FBF8F3] lg:p-5 xl:col-span-4 xl:p-6">
            {propertyDetailsUnlocked ? (
              /* Desktop Luxury Property Hero Card (Unlocked ONLY after ID is received) */
              <div className="hidden overflow-hidden rounded-2xl border border-[#E9DEC9] bg-white shadow-[0_4px_18px_rgba(31,26,20,0.06)] lg:block lg:shrink-0">
                <div className="relative h-36 w-full overflow-hidden xl:h-40">
                  <Image
                    src="/images/hero-banner.jpg"
                    alt={stay.unit.name}
                    fill
                    sizes="(min-width: 1024px) 34vw, 1px"
                    className="object-cover object-center"
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(24,18,12,0.08) 0%, rgba(24,18,12,0.78) 100%)',
                    }}
                  />
                  <div className="absolute inset-x-4 bottom-3 text-start text-white">
                    <p className="font-serif text-lg font-bold leading-snug">
                      {stay.unit.name}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11.5px] text-white/85">
                      <MapPin
                        className="h-3.5 w-3.5 shrink-0 text-[#F5DC92]"
                        aria-hidden="true"
                      />
                      <span className="truncate">{stay.unit.address}</span>
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 divide-x divide-[#EFE6D6] bg-white px-2 py-2.5 text-center text-[11px] rtl:divide-x-reverse">
                  <div className="px-2">
                    <p className="text-[10px] font-medium text-[#8E816F]">
                      {t.stayMeta.checkInFrom}
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-1 font-semibold text-[#1F1A14]">
                      <Clock className="h-3 w-3 text-[#B8860B]" aria-hidden="true" />
                      <span>{stay.unit.checkInTime}</span>
                    </p>
                  </div>
                  <div className="px-2">
                    <p className="text-[10px] font-medium text-[#8E816F]">
                      {t.stayMeta.checkOutBy}
                    </p>
                    <p className="mt-0.5 font-semibold text-[#1F1A14]">
                      {stay.unit.checkOutTime}
                    </p>
                  </div>
                  <div className="px-2">
                    <p className="text-[10px] font-medium text-[#8E816F]">
                      {t.stayMeta.guestsRegistered}
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-1 font-semibold text-[#1F1A14]">
                      <Users className="h-3 w-3 text-[#B8860B]" aria-hidden="true" />
                      <span>
                        {stay.intake.completedGuestCount}/{stay.intake.requiredGuestCount}
                      </span>
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              /* Desktop Step 1 Mandatory ID Registration Gate Card (Shown BEFORE any property details) */
              <div className="hidden rounded-2xl border border-[#DFC06C] bg-gradient-to-b from-[#FFFDF8] to-[#F7EED8] p-4 text-start shadow-[0_6px_20px_rgba(184,134,11,0.12)] lg:block lg:shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1F1A14] px-2.5 py-1 text-[10.5px] font-bold text-[#F5DC92]">
                    <IdCard className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.idGate.stepBadge}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#DFC06C] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#7A5907]">
                    <Users className="h-3 w-3 text-[#B8860B]" aria-hidden="true" />
                    <span>
                      {stay.intake.completedGuestCount}/{stay.intake.requiredGuestCount}
                    </span>
                  </span>
                </div>
                <p className="mt-3 font-serif text-base font-bold leading-snug text-[#1F1A14]">
                  {t.idGate.title}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#5A4D3F]">
                  {t.idGate.description}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveAction('idRegistration')}
                  className="mt-3.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-[#B8860B]/25 transition hover:brightness-105"
                >
                  <span>{t.idGate.ctaButton}</span>
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* SINGLE 3x3 Interactive Quick-Action Grid (Step 1: ID Registration First) */}
            <div className="order-2 lg:order-none lg:shrink-0">
              <QuickActionGrid
                language={language}
                intake={stay.intake}
                propertyDetailsUnlocked={propertyDetailsUnlocked}
                openMaintenanceCount={openMaintenanceCount}
                onSelectAction={(action) => setActiveAction(action)}
                className="lg:gap-3 lg:px-0 lg:py-0"
              />
            </div>

            {/* Desktop Pre-Arrival Readiness Card */}
            <div className="hidden rounded-2xl border border-[#EFE6D6] bg-white/95 p-4 text-start shadow-[0_2px_12px_rgba(31,26,20,0.04)] lg:block lg:shrink-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#1F1A14]">
                  {t.desktop.stayOverviewTitle}
                </p>
                <span className="text-xs font-bold text-[#B8860B]">{intakePercent}%</span>
              </div>

              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#F4EDE1]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    stay.intake.isComplete
                      ? 'bg-emerald-600'
                      : 'bg-gradient-to-r from-[#C59B27] to-[#B8860B]'
                  }`}
                  style={{ width: `${intakePercent}%` }}
                />
              </div>

              {stay.intake.isComplete ? (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs font-medium text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{t.modals.idRegistration.readyBanner}</span>
                </div>
              ) : (
                <>
                  <p className="mt-2.5 text-[11px] leading-relaxed text-[#665B4C]">
                    {t.stayMeta.privateEncryptedNote}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveAction('idRegistration')}
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm shadow-[#B8860B]/25 transition hover:brightness-105"
                  >
                    <span>{t.desktop.completeRegistrationCta}</span>
                    <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          </aside>

          {/* END AI CHAT WORKSPACE (Desktop) / Flattened via `contents` on Mobile */}
          <div className="contents lg:col-span-7 lg:flex lg:min-h-0 lg:flex-col lg:overflow-hidden lg:bg-[#F7F1E7]/75 xl:col-span-8">
            {/* Desktop Subtle Chat Status Bar */}
            <div className="hidden items-center justify-between border-b border-[#E9DEC9]/80 bg-white/75 px-8 py-3 backdrop-blur-sm lg:flex">
              <div className="flex items-center gap-2.5">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-600" />
                </span>
                <span className="text-xs font-semibold text-[#1F1A14]">
                  {t.desktop.conciergeOnlineLabel}
                </span>
              </div>
              {propertyDetailsUnlocked && stay.unit.detUnitCode ? (
                <span className="rounded-full border border-[#E9DEC9] bg-[#FBF8F3] px-2.5 py-0.5 font-mono text-[11px] text-[#665B4C]">
                  DET · {stay.unit.detUnitCode}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveAction('idRegistration')}
                  className="inline-flex items-center gap-1 rounded-full border border-[#DFC06C] bg-[#FEF6DF] px-2.5 py-0.5 text-[11px] font-semibold text-[#7A5907] transition hover:bg-[#F6ECCE]"
                >
                  <Lock className="h-3 w-3 text-[#B8860B]" aria-hidden="true" />
                  <span>{t.idGate.stepBadge}</span>
                </button>
              )}
            </div>

            {/* Scrollable Chat Feed Wrapper (`contents` on mobile, dedicated scroll pane on desktop) */}
            <div className="contents lg:block lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-8 lg:py-6">
              <div className="contents lg:mx-auto lg:flex lg:w-full lg:max-w-[780px] lg:flex-col lg:gap-4">
                {stay.booking.needsStaffTakeover && (
                  <div className="order-1 mx-4 flex items-start gap-2 rounded-2xl border border-[#DFC06C] bg-[#FEF6DF] px-3.5 py-2.5 text-start text-xs font-medium text-[#6B4A06] lg:order-none lg:mx-0">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B8860B]" />
                    <span>
                      {language === 'ar'
                        ? 'تم إشعار فريق عمليات TruStay وتفعيل متابعة الموظف المختص لهذه المحادثة.'
                        : language === 'fr'
                          ? "L'équipe TruStay Operations a été alertée et reprend votre dossier en direct."
                          : language === 'hi'
                            ? 'TruStay ऑपरेशंस टीम को अलर्ट भेज दिया गया है और स्टाफ सहायता सक्रिय है।'
                            : 'TruStay Operations has been alerted — this thread is flagged for direct human staff takeover.'}
                    </span>
                  </div>
                )}

                {bannerError && (
                  <div className="order-1 mx-4 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-start text-xs font-medium text-red-900 lg:order-none lg:mx-0">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>{bannerError}</span>
                  </div>
                )}

                {/* SINGLE Initial Bot Greeting Bubble (Exact Mockup Parity on Mobile, Spacious Luxury Card on Desktop) */}
                <section
                  aria-label="Welcome message"
                  className="order-1 px-4 pt-1 lg:order-none lg:px-0 lg:pt-0"
                >
                  <div className="flex items-start gap-2.5 lg:gap-3.5">
                    <div
                      aria-hidden="true"
                      className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#C59B27] to-[#A6790A] text-white shadow-sm shadow-[#B8860B]/30 lg:h-11 lg:w-11"
                    >
                      <Bot className="h-5 w-5" />
                    </div>

                    <div className="relative flex-1 rounded-2xl rounded-ss-md border border-[#EFE6D6] bg-white/95 px-4 py-3 text-start shadow-[0_2px_12px_rgba(31,26,20,0.05)] lg:max-w-[85%] lg:px-5 lg:py-4">
                      <p className="text-[13.5px] font-bold leading-snug text-[#1F1A14] lg:text-[15px]">
                        <span className="me-1" aria-hidden="true">
                          👋
                        </span>
                        {t.greetingHeadline}
                      </p>
                      <p className="mt-1 text-[13px] leading-relaxed text-[#2F271E] lg:mt-1.5 lg:text-sm">
                        {t.greetingBody}
                      </p>
                      <p className="mt-1.5 text-end text-[10px] font-medium text-[#9A8D7B]">
                        {greetingTime}
                      </p>
                    </div>
                  </div>
                </section>

                {/* Mobile & Chat-Inline Step 1 Mandatory ID Registration Banner (Shown when ID is not yet completed) */}
                {!propertyDetailsUnlocked && (
                  <section
                    aria-label="Step 1 ID Registration Required"
                    className="order-1 mx-4 rounded-2xl border border-[#DFC06C] bg-gradient-to-b from-[#FFFDF8] to-[#F7EED8] p-3.5 text-start shadow-[0_4px_16px_rgba(184,134,11,0.1)] lg:order-none lg:mx-0 lg:ms-14 lg:max-w-[85%] lg:p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1F1A14] px-2.5 py-0.5 text-[10.5px] font-bold text-[#F5DC92]">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        <span>{t.idGate.stepBadge}</span>
                      </span>
                      <span className="rounded-full border border-[#DFC06C] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#7A5907]">
                        {stay.intake.completedGuestCount}/{stay.intake.requiredGuestCount}{' '}
                        {t.stayMeta.guestsRegistered}
                      </span>
                    </div>
                    <p className="mt-2 text-[13px] font-bold text-[#1F1A14] lg:text-sm">
                      {t.idGate.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#5A4D3F]">
                      {t.idGate.description}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveAction('idRegistration')}
                      className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-[#B8860B]/25 transition hover:brightness-105 sm:w-auto"
                    >
                      <IdCard className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.idGate.ctaButton}</span>
                      <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                    </button>
                  </section>
                )}

                {/* Desktop Starter Prompt Chips (shown when chat is fresh so wide canvas feels alive) */}
                {stay.messages.length === 0 && !streamingReply && (
                  <div className="hidden ps-14 lg:block">
                    <p className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#8C6D1F]">
                      <Sparkles className="h-3.5 w-3.5 text-[#C59B27]" aria-hidden="true" />
                      <span>{t.desktop.suggestedQuestionsLabel}</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {activeSuggestedPrompts.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          disabled={isSending}
                          onClick={() => void handleSendMessage(prompt)}
                          className="rounded-full border border-[#E4D5B7] bg-white/90 px-3.5 py-2 text-start text-xs font-medium text-[#1F1A14] shadow-2xs transition hover:border-[#C59B27] hover:bg-[#FBF8F3] hover:text-[#7A5907] disabled:opacity-50"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* SINGLE Persisted Live Chat Conversation Thread */}
                {(stay.messages.length > 0 || Boolean(streamingReply)) && (
                  <section
                    aria-label="Concierge conversation"
                    className="order-3 space-y-3 px-4 pb-3 pt-1 lg:order-none lg:space-y-4 lg:px-0 lg:pb-2 lg:pt-0"
                  >
                    {stay.messages.map((msg) => {
                      const isGuest = msg.sender === 'guest';
                      return (
                        <div
                          key={msg.id}
                          className={`flex items-start gap-2.5 lg:gap-3 ${
                            isGuest ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          {!isGuest && (
                            <div
                              aria-hidden="true"
                              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#C59B27] to-[#A6790A] text-white shadow-xs lg:h-9 lg:w-9"
                            >
                              <Bot className="h-4 w-4" />
                            </div>
                          )}

                          <div
                            className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-start text-[13px] leading-relaxed shadow-xs lg:max-w-[74%] lg:px-4 lg:py-3 lg:text-sm ${
                              isGuest
                                ? 'rounded-se-md bg-gradient-to-b from-[#C59B27] to-[#B8860B] text-white'
                                : 'rounded-ss-md border border-[#EFE6D6] bg-white text-[#1F1A14]'
                            }`}
                          >
                            <p className="whitespace-pre-line">
                              {renderFormattedMessageText(msg.content)}
                            </p>
                            {msg.attachments.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {msg.attachments.map((att) => (
                                  <span
                                    key={att.storagePath}
                                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10.5px] font-medium ${
                                      isGuest
                                        ? 'bg-white/20 text-white'
                                        : 'bg-[#F6ECCE] text-[#7A5907]'
                                    }`}
                                  >
                                    <FileText className="h-3 w-3 shrink-0" />
                                    <span className="max-w-[140px] truncate">
                                      {att.fileName}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            )}
                            {!isGuest &&
                              typeof msg.metadata?.bookingDocumentId === 'string' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleDownloadBookingPdf(
                                      String(msg.metadata.bookingDocumentId)
                                    )
                                  }
                                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] px-3 py-1.5 text-[11.5px] font-semibold text-white shadow-xs transition hover:brightness-105"
                                >
                                  <Download className="h-3.5 w-3.5 shrink-0" />
                                  <span>
                                    {typeof msg.metadata?.invoiceNumber === 'string'
                                      ? `${msg.metadata.invoiceNumber}.pdf`
                                      : 'Download PDF'}
                                  </span>
                                </button>
                              )}
                            <p
                              className={`mt-1 text-end text-[9.5px] ${
                                isGuest ? 'text-white/80' : 'text-[#9A8D7B]'
                              }`}
                            >
                              {formatMessageTime(msg.createdAt)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                    {streamingReply && (
                      <div className="flex items-start justify-start gap-2.5 lg:gap-3">
                        <div
                          aria-hidden="true"
                          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#C59B27] to-[#A6790A] text-white shadow-xs lg:h-9 lg:w-9"
                        >
                          <Bot className="h-4 w-4" />
                        </div>
                        <div className="max-w-[82%] rounded-2xl rounded-ss-md border border-[#E9DEC9] bg-white px-3.5 py-2.5 text-start text-[13px] leading-relaxed text-[#1F1A14] shadow-xs lg:max-w-[74%] lg:px-4 lg:py-3 lg:text-sm">
                          <p className="whitespace-pre-line">
                            {renderFormattedMessageText(streamingReply)}
                            <span className="ms-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-[#B8860B] align-middle" />
                          </p>
                        </div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </section>
                )}
              </div>
            </div>

            {/* SINGLE Persistent Bottom Chat Composer */}
            <div className="sticky bottom-0 z-20 order-4 mt-auto lg:static lg:order-none lg:mt-0 lg:shrink-0">
              <ChatComposer
                language={language}
                isSending={isSending}
                isUploading={isUploading}
                pendingAttachments={pendingAttachments}
                onUploadAttachment={handleUploadAttachment}
                onRemoveAttachment={(path) =>
                  setPendingAttachments((prev) =>
                    prev.filter((item) => item.storagePath !== path)
                  )
                }
                onSendMessage={handleSendMessage}
              />
            </div>
          </div>
        </main>

        {/* Quick-Action Interactive Sheets / Modals */}
        <QuickActionModals
          key={activeAction ?? 'closed'}
          activeAction={activeAction}
          language={language}
          stay={stay}
          authHeaders={authHeaders}
          onClose={() => setActiveAction(null)}
          onSelectAction={(action) => setActiveAction(action)}
          onRefreshStay={refreshStay}
          onAskConcierge={handleSendMessage}
        />
      </div>
    </div>
  );
}
