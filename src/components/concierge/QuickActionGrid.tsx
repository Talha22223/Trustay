'use client';

import {
  ArrowRight,
  CalendarCheck,
  Car,
  CheckCircle2,
  ClipboardList,
  IdCard,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  Waves,
  Wifi,
  Wrench,
} from 'lucide-react';
import { TRANSLATIONS } from '@/lib/i18n/translations';
import type { IntakeEvaluation, Language } from '@/types/domain';

export type QuickActionId =
  | 'checkin'
  | 'idRegistration'
  | 'keyless'
  | 'wifi'
  | 'parking'
  | 'facilities'
  | 'houseRules'
  | 'localTips'
  | 'checkout'
  | 'maintenance';

interface QuickActionGridProps {
  language: Language;
  intake: IntakeEvaluation;
  propertyDetailsUnlocked: boolean;
  openMaintenanceCount?: number;
  onSelectAction: (action: QuickActionId) => void;
  className?: string;
}

const ACTION_CONFIG: ReadonlyArray<{
  id: QuickActionId;
  Icon: typeof CalendarCheck;
}> = [
  { id: 'idRegistration', Icon: IdCard },
  { id: 'checkin', Icon: CalendarCheck },
  { id: 'keyless', Icon: KeyRound },
  { id: 'wifi', Icon: Wifi },
  { id: 'parking', Icon: Car },
  { id: 'facilities', Icon: Waves },
  { id: 'houseRules', Icon: ClipboardList },
  { id: 'localTips', Icon: MapPin },
  { id: 'checkout', Icon: LogOut },
];

export function QuickActionGrid({
  language,
  intake,
  propertyDetailsUnlocked,
  openMaintenanceCount = 0,
  onSelectAction,
  className = '',
}: QuickActionGridProps) {
  const t = TRANSLATIONS[language];
  const maintenanceLocked = !propertyDetailsUnlocked;

  return (
    <section
      aria-label="Quick Actions"
      className={`grid grid-cols-3 gap-2.5 px-4 py-2 ${className}`}
    >
      {ACTION_CONFIG.map(({ id, Icon }) => {
        const isIdCard = id === 'idRegistration';
        const isLocked = !isIdCard && !propertyDetailsUnlocked;
        const idDone = intake.isIdRegistrationComplete;

        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelectAction(id)}
            data-locked={isLocked ? 'true' : 'false'}
            className={`group relative flex min-h-[104px] flex-col items-center justify-center gap-2 rounded-2xl border px-2 py-3 text-center transition duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8860B] ${
              isIdCard && !propertyDetailsUnlocked
                ? 'border-[#C59B27] bg-white ring-2 ring-[#C59B27]/25 shadow-[0_6px_18px_rgba(184,134,11,0.16)] hover:brightness-[1.01]'
                : isLocked
                  ? 'border-[#EAE1D0] bg-[#F7F2E9]/90 opacity-85 shadow-none hover:border-[#D7C49E]'
                  : 'border-[#EFE6D6] bg-white/95 shadow-[0_2px_10px_rgba(31,26,20,0.05)] hover:border-[#C59B27] hover:shadow-[0_4px_14px_rgba(184,134,11,0.14)]'
            }`}
          >
            {isIdCard && !idDone && (
              <span className="absolute top-1.5 end-1.5 rounded-full bg-gradient-to-b from-[#C59B27] to-[#B8860B] px-1.5 py-0.5 text-[9px] font-bold text-white shadow-2xs">
                {t.idGate.stepPill}
              </span>
            )}
            {isIdCard && idDone && (
              <CheckCircle2
                className="absolute top-2 end-2 h-3.5 w-3.5 text-emerald-600"
                aria-hidden="true"
              />
            )}
            {isLocked && (
              <span
                title={t.idGate.lockedPill}
                className="absolute top-2 end-2 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#EFE6D6] text-[#8E7C60]"
                aria-hidden="true"
              >
                <Lock className="h-2.5 w-2.5" />
              </span>
            )}
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${
                isLocked
                  ? 'bg-[#EFE8DB] text-[#9A8B74]'
                  : 'bg-[#FBF8F3] text-[#B8860B] group-hover:bg-[#F6ECCE] group-hover:text-[#986D05]'
              }`}
            >
              <Icon className="h-6 w-6 stroke-[1.75]" aria-hidden="true" />
            </span>
            <span
              className={`line-clamp-3 text-[11.5px] font-semibold leading-tight ${
                isLocked ? 'text-[#6D6150]' : 'text-[#1F1A14]'
              }`}
            >
              {t.actions[id]}
            </span>
          </button>
        );
      })}

      {/* Full-Width Maintenance Request Action Card (routes directly to Maintenance Department) */}
      <button
        type="button"
        onClick={() => onSelectAction('maintenance')}
        data-locked={maintenanceLocked ? 'true' : 'false'}
        className={`group relative col-span-3 flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-start transition duration-150 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8860B] ${
          maintenanceLocked
            ? 'border-[#EAE1D0] bg-[#F7F2E9]/90 opacity-85 shadow-none hover:border-[#D7C49E]'
            : 'border-[#E6D6B8] bg-white/95 shadow-[0_2px_10px_rgba(31,26,20,0.05)] hover:border-[#C59B27] hover:shadow-[0_4px_14px_rgba(184,134,11,0.14)]'
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
              maintenanceLocked
                ? 'bg-[#EFE8DB] text-[#9A8B74]'
                : 'bg-[#FBF8F3] text-[#B8860B] group-hover:bg-[#F6ECCE] group-hover:text-[#986D05]'
            }`}
          >
            <Wrench className="h-5 w-5 stroke-[1.8]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`text-xs font-bold ${
                  maintenanceLocked ? 'text-[#6D6150]' : 'text-[#1F1A14]'
                }`}
              >
                {t.actions.maintenance}
              </span>
              {!maintenanceLocked && openMaintenanceCount > 0 && (
                <span className="rounded-full bg-[#FEF3D6] px-2 py-0.5 text-[10px] font-bold text-[#8B6208]">
                  {openMaintenanceCount}
                </span>
              )}
            </div>
            <p className="truncate text-[11px] text-[#6D6150]">
              {t.modals.maintenance.cardSubtitle}
            </p>
          </div>
        </div>
        {maintenanceLocked ? (
          <span
            title={t.idGate.lockedPill}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFE6D6] text-[#8E7C60]"
            aria-hidden="true"
          >
            <Lock className="h-3 w-3" />
          </span>
        ) : (
          <ArrowRight
            className="h-4 w-4 shrink-0 text-[#B8860B] transition group-hover:translate-x-0.5 rtl:rotate-180"
            aria-hidden="true"
          />
        )}
      </button>
    </section>
  );
}
