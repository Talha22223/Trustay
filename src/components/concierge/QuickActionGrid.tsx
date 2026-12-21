'use client';

import {
  CalendarCheck,
  Car,
  ClipboardList,
  IdCard,
  KeyRound,
  LogOut,
  MapPin,
  Waves,
  Wifi,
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
  | 'checkout';

interface QuickActionGridProps {
  language: Language;
  intake: IntakeEvaluation;
  onSelectAction: (action: QuickActionId) => void;
  className?: string;
}

const ACTION_CONFIG: ReadonlyArray<{
  id: QuickActionId;
  Icon: typeof CalendarCheck;
}> = [
  { id: 'checkin', Icon: CalendarCheck },
  { id: 'idRegistration', Icon: IdCard },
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
  onSelectAction,
  className = '',
}: QuickActionGridProps) {
  const t = TRANSLATIONS[language];

  return (
    <section
      aria-label="Quick Actions"
      className={`grid grid-cols-3 gap-2.5 px-4 py-2 ${className}`}
    >
      {ACTION_CONFIG.map(({ id, Icon }) => {
        const showIntakeBadge = id === 'idRegistration';
        const intakeDone = intake.isComplete;

        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelectAction(id)}
            className="group relative flex min-h-[104px] flex-col items-center justify-center gap-2 rounded-2xl border border-[#EFE6D6] bg-white/95 px-2 py-3 text-center shadow-[0_2px_10px_rgba(31,26,20,0.05)] transition duration-150 hover:border-[#C59B27] hover:shadow-[0_4px_14px_rgba(184,134,11,0.14)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8860B]"
          >
            {showIntakeBadge && (
              <span
                className={`absolute top-2 end-2 h-2 w-2 rounded-full ${
                  intakeDone ? 'bg-emerald-600' : 'bg-[#C59B27]'
                }`}
                aria-hidden="true"
              />
            )}
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FBF8F3] text-[#B8860B] transition group-hover:bg-[#F6ECCE] group-hover:text-[#986D05]">
              <Icon className="h-6 w-6 stroke-[1.75]" aria-hidden="true" />
            </span>
            <span className="line-clamp-3 text-[11.5px] font-semibold leading-tight text-[#1F1A14]">
              {t.actions[id]}
            </span>
          </button>
        );
      })}
    </section>
  );
}
