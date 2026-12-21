'use client';

import Image from 'next/image';
import {
  AlertCircle,
  Globe2,
  KeyRound,
  Loader2,
  QrCode,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LanguageSwitcher, TruStayLogoMark } from '@/components/concierge/BrandControls';
import { getDirection, TRANSLATIONS } from '@/lib/i18n/translations';
import type { Language, StayBundle } from '@/types/domain';

interface StayVerificationGateProps {
  presetReservationCode?: string;
  initialLanguage?: Language;
  initialError?: string | null;
}

const HIGHLIGHT_ICONS = [ShieldCheck, KeyRound, Globe2] as const;

export function StayVerificationGate({
  presetReservationCode = '',
  initialLanguage = 'en',
  initialError = null,
}: StayVerificationGateProps) {
  const router = useRouter();
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [reservationCode, setReservationCode] = useState(presetReservationCode);
  const [phone, setPhone] = useState('');
  const [qrLink, setQrLink] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);

  const dir = getDirection(language);
  const t = TRANSLATIONS[language];

  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = language;
  }, [dir, language]);

  async function handleSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const payload = qrLink.trim()
        ? {
            qrPayload: qrLink.trim(),
            preferredLang: language,
          }
        : {
            reservationCode: reservationCode.trim().toUpperCase(),
            phone: phone.trim(),
            preferredLang: language,
          };

      const response = await fetch('/api/qr/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = (await response.json()) as {
        stay?: StayBundle;
        error?: { message?: string };
      };

      if (!response.ok || !json.stay) {
        throw new Error(
          json.error?.message || 'Unable to verify reservation details.'
        );
      }

      const targetPath = `/stay/${encodeURIComponent(json.stay.booking.reservationCode)}`;
      router.push(targetPath);
      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Verification failed.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      dir={dir}
      lang={language}
      className="min-h-screen w-full bg-[#FBF8F3] sm:bg-[#EFE7DA] sm:py-6 lg:bg-[#FBF8F3] lg:py-0"
    >
      <div className="relative mx-auto flex min-h-screen w-full flex-col bg-[#FBF8F3] sm:min-h-[780px] sm:max-w-[520px] sm:overflow-hidden sm:rounded-[34px] sm:border sm:border-[#E6D9C2] sm:shadow-[0_24px_70px_rgba(31,26,20,0.16)] md:max-w-[600px] lg:grid lg:min-h-screen lg:max-w-none lg:grid-cols-12 lg:overflow-visible lg:rounded-none lg:border-0 lg:shadow-none">
        {/* Single Responsive Language Switcher: over hero top-end on mobile/tablet, panel top-end on desktop */}
        <div className="absolute top-3.5 end-3.5 z-40 lg:top-7 lg:end-8 xl:end-12">
          <LanguageSwitcher language={language} onSelectLanguage={setLanguage} />
        </div>

        {/* START COLUMN: Mobile Hero Header (< lg) -> Full-Height Dubai Luxury Showcase (lg+) */}
        <section className="relative flex flex-col lg:col-span-7 lg:min-h-screen lg:justify-between lg:overflow-hidden">
          {/* Hero Photography */}
          <div className="relative h-56 w-full overflow-hidden sm:h-60 lg:absolute lg:inset-0 lg:h-full">
            <Image
              src="/images/hero-banner.jpg"
              alt="TruStay Dubai Business Bay Residence"
              fill
              priority
              sizes="(max-width: 1023px) 100vw, 58vw"
              className="object-cover object-center"
            />
            {/* Mobile & Tablet Soft Cream Fade (Exact Mockup Parity) */}
            <div
              className="pointer-events-none absolute inset-0 lg:hidden"
              style={{
                background:
                  'linear-gradient(180deg, rgba(251,248,243,0.78) 0%, rgba(251,248,243,0.45) 38%, rgba(251,248,243,0.18) 65%, rgba(251,248,243,0.96) 94%, #FBF8F3 100%)',
              }}
            />
            {/* Desktop Architectural Scrim (Airy ivory top for dark logo, luminous center, rich bronze-charcoal editorial base) */}
            <div
              className="pointer-events-none hidden lg:block lg:absolute lg:inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(251,248,243,0.92) 0%, rgba(251,248,243,0.52) 19%, rgba(251,248,243,0.06) 40%, rgba(24,18,12,0.38) 62%, rgba(24,18,12,0.88) 100%)',
              }}
            />

            {/* Single Responsive Brand Mark: centered in mobile banner -> top-start bar on desktop */}
            <div className="relative z-10 flex flex-col items-center pt-7 text-center lg:flex-row lg:items-center lg:justify-between lg:px-10 lg:pt-8 lg:text-start xl:px-14 xl:pt-10">
              <TruStayLogoMark tagline={t.brandTagline} responsiveCompact />
              <span className="hidden items-center gap-1.5 rounded-full border border-[#DFC98E]/80 bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-[#7A5907] shadow-xs backdrop-blur-md lg:inline-flex">
                <Sparkles className="h-3.5 w-3.5 text-[#C59B27]" aria-hidden="true" />
                <span>{t.desktop.portalTag}</span>
              </span>
            </div>
          </div>

          {/* Desktop spacer pushes editorial block cleanly to bottom of full-height hero without overlapping top brand bar */}
          <div className="hidden lg:block lg:min-h-[130px] lg:flex-1" />

          {/* Single Editorial Title & Attribution: centered below banner on mobile, luxury bottom hero on desktop */}
          <div className="relative z-10 -mt-6 flex flex-col items-center px-4 pb-2 text-center lg:mt-0 lg:items-start lg:px-10 lg:pb-10 lg:text-start xl:px-14 xl:pb-12">
            <h1 className="text-[22px] font-bold tracking-tight text-[#1F1A14] lg:order-2 lg:font-serif lg:text-4xl lg:leading-tight lg:text-white xl:text-[44px]">
              {t.conciergeTitle}
            </h1>

            <p className="mt-0.5 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#5A4D3F] lg:order-1 lg:mb-3 lg:mt-0 lg:rounded-full lg:border lg:border-[#E7C86B]/40 lg:bg-[#1F1A14]/55 lg:px-3.5 lg:py-1.5 lg:text-[#F6ECCE] lg:backdrop-blur-md">
              <Sparkles
                className="h-3.5 w-3.5 text-[#C59B27] lg:text-[#E7C86B]"
                aria-hidden="true"
              />
              <span>{t.poweredBy}</span>
            </p>

            <p className="mt-3 hidden max-w-xl text-sm leading-relaxed text-white/85 lg:order-3 lg:block xl:text-[15px]">
              {t.desktop.heroSubtitle}
            </p>

            {/* Desktop Luxury Feature Highlights */}
            <div className="mt-7 hidden grid-cols-3 gap-3.5 lg:order-4 lg:grid">
              {t.desktop.highlights.map((item, idx) => {
                const Icon = HIGHLIGHT_ICONS[idx % HIGHLIGHT_ICONS.length]!;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-white/18 bg-white/12 p-4 text-start backdrop-blur-md transition hover:border-[#E7C86B]/50 hover:bg-white/16"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#C59B27]/25 text-[#F5DC92]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <p className="mt-2.5 text-xs font-bold text-white xl:text-[13px]">
                      {item.title}
                    </p>
                    <p className="mt-1 text-[11px] leading-snug text-white/75">
                      {item.subtitle}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* END COLUMN: Verification Card (Mobile vertical flow -> Desktop centered luxury intake column) */}
        <main className="flex flex-1 flex-col justify-between px-5 pb-8 pt-2 text-start lg:col-span-5 lg:border-s lg:border-[#E9DEC9] lg:bg-[#FBF8F3] lg:px-10 lg:py-8 xl:px-14">
          {/* Desktop Top Spacer (aligns visually with LanguageSwitcher at top-end) */}
          <div className="hidden lg:flex lg:h-9 lg:items-center">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8C6D1F]">
              TruStay · Dubai
            </span>
          </div>

          <div className="w-full lg:my-auto lg:mx-auto lg:max-w-[460px]">
            <div className="rounded-3xl border border-[#EFE6D6] bg-white/95 p-5 shadow-[0_4px_18px_rgba(31,26,20,0.06)] lg:rounded-[28px] lg:p-8 lg:shadow-[0_18px_50px_rgba(31,26,20,0.08)]">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6ECCE] text-[#B8860B] lg:h-11 lg:w-11">
                  <QrCode className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#1F1A14] lg:text-lg">
                    {t.verify.title}
                  </h2>
                  <p className="text-xs text-[#665B4C] lg:text-[13px]">
                    {t.verify.subtitle}
                  </p>
                </div>
              </div>

              {errorMessage && (
                <div className="mt-4 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1F1A14]">
                    {t.verify.reservationCodeLabel}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={reservationCode}
                    onChange={(e) => setReservationCode(e.target.value)}
                    placeholder={t.verify.reservationCodePlaceholder}
                    disabled={Boolean(qrLink.trim())}
                    className="mt-1.5 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3.5 py-2.5 text-start font-mono text-sm uppercase text-[#1F1A14] transition focus:border-[#B8860B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C59B27]/20 disabled:opacity-50 lg:py-3"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1F1A14]">
                    {t.verify.phoneLabel}
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={t.verify.phonePlaceholder}
                    disabled={Boolean(qrLink.trim())}
                    className="mt-1.5 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3.5 py-2.5 text-start text-sm text-[#1F1A14] transition focus:border-[#B8860B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C59B27]/20 disabled:opacity-50 lg:py-3"
                  />
                </div>

                {!presetReservationCode && (
                  <>
                    <div className="flex items-center gap-3 py-0.5">
                      <span className="h-px flex-1 bg-[#E9DEC9]" />
                      <span className="text-[11px] font-semibold text-[#8E816F]">
                        {t.verify.orDivider}
                      </span>
                      <span className="h-px flex-1 bg-[#E9DEC9]" />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1F1A14]">
                        {t.verify.qrLinkLabel}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={qrLink}
                        onChange={(e) => setQrLink(e.target.value)}
                        placeholder={t.verify.qrLinkPlaceholder}
                        className="mt-1.5 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3.5 py-2.5 text-start text-xs text-[#1F1A14] transition focus:border-[#B8860B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C59B27]/20 lg:py-3"
                      />
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    (!qrLink.trim() && (!reservationCode.trim() || !phone.trim()))
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] py-3 text-sm font-semibold text-white shadow-md shadow-[#B8860B]/25 transition hover:brightness-105 active:scale-[0.99] disabled:opacity-50 lg:py-3.5"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{t.verify.verifyingButton}</span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4" />
                      <span>{t.verify.submitButton}</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>

          {/* Desktop Subtle Compliance Footer */}
          <footer className="mt-6 hidden text-center text-[11px] font-medium text-[#7A6E5E] lg:block">
            {t.desktop.trustFooter}
          </footer>
        </main>
      </div>
    </div>
  );
}
