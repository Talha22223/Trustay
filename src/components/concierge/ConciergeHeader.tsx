'use client';

import Image from 'next/image';
import { CalendarDays, Lock, Sparkles } from 'lucide-react';
import { LanguageSwitcher, TruStayLogoMark } from '@/components/concierge/BrandControls';
import { TRANSLATIONS } from '@/lib/i18n/translations';
import type { BookingStatus, Language } from '@/types/domain';

interface ConciergeHeaderProps {
  language: Language;
  onSelectLanguage: (lang: Language) => void;
  isUpdatingLanguage?: boolean;
  unitName?: string;
  propertyDetailsUnlocked?: boolean;
  reservationCode?: string;
  checkInDate?: string;
  checkOutDate?: string;
  bookingStatus?: BookingStatus;
  completedGuests?: number;
  requiredGuests?: number;
}

const STATUS_BADGE_STYLES: Record<BookingStatus, string> = {
  pending_info: 'bg-[#F6ECCE] text-[#7A5907] border-[#E0C882]',
  partial_info: 'bg-[#FEF3D6] text-[#8B6208] border-[#DFC06C]',
  ready_for_reception: 'bg-[#E9F5EC] text-[#1D5E32] border-[#B8DEC2]',
  completed: 'bg-[#E5F2EE] text-[#125243] border-[#A7D7C9]',
};

export function ConciergeHeader({
  language,
  onSelectLanguage,
  isUpdatingLanguage = false,
  unitName,
  propertyDetailsUnlocked = false,
  reservationCode,
  checkInDate,
  checkOutDate,
  bookingStatus,
  completedGuests,
  requiredGuests,
}: ConciergeHeaderProps) {
  const t = TRANSLATIONS[language];

  return (
    <header className="relative w-full overflow-visible lg:z-30 lg:flex lg:h-[76px] lg:shrink-0 lg:items-center lg:justify-between lg:gap-4 lg:border-b lg:border-[#E9DEC9] lg:bg-white/95 lg:px-6 lg:backdrop-blur-md xl:px-8">
      {/* START GROUP: Mobile Hero Banner (< lg) -> Compact Luxury Brand + Title Strip (lg+) */}
      <div className="lg:flex lg:items-center lg:gap-4">
        {/* Property Hero Banner (Mobile/Tablet full banner; Desktop compact logo wrapper) */}
        <div className="relative h-56 w-full overflow-hidden sm:h-60 lg:h-auto lg:w-auto lg:overflow-visible">
          <Image
            src="/images/hero-banner.jpg"
            alt={
              propertyDetailsUnlocked && unitName
                ? unitName
                : 'TruStay Dubai Vacation Residence'
            }
            fill
            priority
            sizes="(max-width: 1023px) 100vw, 1px"
            className="object-cover object-center lg:hidden"
          />
          {/* Soft cream gradient wash for high-contrast logo & seamless blend into #FBF8F3 */}
          <div
            className="pointer-events-none absolute inset-0 lg:hidden"
            style={{
              background:
                'linear-gradient(180deg, rgba(251,248,243,0.78) 0%, rgba(251,248,243,0.45) 38%, rgba(251,248,243,0.18) 65%, rgba(251,248,243,0.96) 94%, #FBF8F3 100%)',
            }}
          />

          {/* Single Responsive TruStay Brand Mark (Mobile centered -> Desktop compact horizontal) */}
          <div className="relative z-10 flex flex-col items-center pt-7 text-center lg:items-start lg:pt-0 lg:text-start">
            <TruStayLogoMark tagline={t.brandTagline} responsiveCompact />
          </div>
        </div>

        {/* Single Title & Attribution: centered below banner fade on mobile, next to logo divider on desktop */}
        <div className="relative -mt-6 px-4 pb-2 text-center lg:mt-0 lg:border-s lg:border-[#E9DEC9] lg:px-0 lg:ps-4 lg:pb-0 lg:text-start">
          <h1 className="text-[22px] font-bold tracking-tight text-[#1F1A14] lg:text-[17px] lg:leading-tight">
            {t.conciergeTitle}
          </h1>
          <p className="mt-0.5 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#5A4D3F] lg:mt-0.5 lg:text-[11.5px]">
            <Sparkles className="h-3.5 w-3.5 text-[#C59B27]" aria-hidden="true" />
            <span>{t.poweredBy}</span>
          </p>
        </div>
      </div>

      {/* CENTER / END-ALIGNED Live Stay Strip (shown when booking is loaded) */}
      {bookingStatus && (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2 px-4 pb-2 text-[11px] lg:mt-0 lg:flex-nowrap lg:px-0 lg:pb-0 lg:text-xs">
          {propertyDetailsUnlocked && unitName ? (
            <span className="rounded-full border border-[#E9DEC9] bg-white/90 px-2.5 py-0.5 font-medium text-[#1F1A14] shadow-xs lg:bg-[#FBF8F3] lg:px-3 lg:py-1">
              {unitName}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#DFC06C] bg-[#FEF6DF] px-2.5 py-0.5 font-semibold text-[#7A5907] shadow-2xs lg:px-3 lg:py-1">
              <Lock className="h-3 w-3 text-[#B8860B]" aria-hidden="true" />
              <span>{t.idGate.stepBadge}</span>
            </span>
          )}
          {reservationCode && (
            <span className="rounded-full border border-[#E9DEC9] bg-white/80 px-2.5 py-0.5 font-mono text-[10.5px] text-[#5A4D3F] lg:bg-[#FBF8F3] lg:px-3 lg:py-1 lg:text-[11px]">
              {reservationCode}
            </span>
          )}
          {checkInDate && checkOutDate && (
            <span className="hidden items-center gap-1.5 rounded-full border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-1 text-[11px] font-medium text-[#5A4D3F] xl:inline-flex">
              <CalendarDays className="h-3.5 w-3.5 text-[#B8860B]" aria-hidden="true" />
              <span dir="ltr">
                {checkInDate} → {checkOutDate}
              </span>
            </span>
          )}
          <span
            className={`rounded-full border px-2.5 py-0.5 font-semibold lg:px-3 lg:py-1 ${STATUS_BADGE_STYLES[bookingStatus]}`}
          >
            {t.statusLabels[bookingStatus]}
            {typeof completedGuests === 'number' && typeof requiredGuests === 'number'
              ? ` · ${completedGuests}/${requiredGuests}`
              : ''}
          </span>
        </div>
      )}

      {/* Single Top-End Language Switcher: floating on mobile banner, inline end of desktop navbar */}
      <div className="absolute top-3.5 end-3.5 z-30 lg:static">
        <LanguageSwitcher
          language={language}
          onSelectLanguage={onSelectLanguage}
          disabled={isUpdatingLanguage}
        />
      </div>
    </header>
  );
}
