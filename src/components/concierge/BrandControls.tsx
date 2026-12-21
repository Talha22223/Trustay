'use client';

import { ChevronDown, Globe } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LANGUAGE_OPTIONS } from '@/lib/i18n/translations';
import type { Language } from '@/types/domain';

interface TruStayLogoMarkProps {
  tagline: string;
  compact?: boolean;
  responsiveCompact?: boolean;
  tone?: 'dark' | 'light';
}

export function TruStayLogoMark({
  tagline,
  compact = false,
  responsiveCompact = false,
  tone = 'dark',
}: TruStayLogoMarkProps) {
  const isLight = tone === 'light';
  const alignClass = compact
    ? 'items-start text-start'
    : responsiveCompact
      ? 'items-center text-center lg:items-start lg:text-start'
      : 'items-center text-center';
  const svgClass = compact
    ? 'mb-0.5 h-4 w-14'
    : responsiveCompact
      ? 'mb-0.5 h-6 w-[86px] lg:h-4 lg:w-14'
      : 'mb-0.5 h-6 w-[86px]';
  const wordmarkClass = compact
    ? 'text-[24px]'
    : responsiveCompact
      ? 'text-[34px] lg:text-[24px]'
      : 'text-[34px]';
  const taglineClass = compact
    ? 'text-[7.5px]'
    : responsiveCompact
      ? 'text-[9.5px] lg:text-[7.5px]'
      : 'text-[9.5px]';

  return (
    <div className={`flex flex-col ${alignClass}`}>
      <svg
        viewBox="0 0 86 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={svgClass}
      >
        <path
          d="M7 20L43 4L79 20"
          stroke={isLight ? '#E7C86B' : '#B8860B'}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M58 10.6V6.5H65V13.8"
          stroke={isLight ? '#F5DC92' : '#C59B27'}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        dir="ltr"
        className={`font-serif font-bold leading-none tracking-tight ${wordmarkClass} ${
          isLight ? 'text-white' : 'text-[#1F1A14]'
        }`}
      >
        TruStay
      </span>
      <span
        className={`mt-1 font-semibold uppercase tracking-[0.24em] ${taglineClass} ${
          isLight ? 'text-white/85' : 'text-[#3F352A]'
        }`}
      >
        {tagline}
      </span>
    </div>
  );
}

interface LanguageSwitcherProps {
  language: Language;
  onSelectLanguage: (lang: Language) => void;
  disabled?: boolean;
  className?: string;
}

export function LanguageSwitcher({
  language,
  onSelectLanguage,
  disabled = false,
  className = '',
}: LanguageSwitcherProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const currentOption =
    LANGUAGE_OPTIONS.find((opt) => opt.code === language) ?? LANGUAGE_OPTIONS[0]!;

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent): void {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  return (
    <div ref={menuRef} className={`relative z-30 ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setDropdownOpen((open) => !open)}
        aria-haspopup="listbox"
        aria-expanded={dropdownOpen}
        aria-label="Select language"
        className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-[#C59B27] to-[#A6790A] ps-3 pe-2.5 py-1.5 text-xs font-semibold tracking-wide text-white shadow-md shadow-[#B8860B]/25 transition hover:brightness-105 active:scale-[0.98] disabled:opacity-75"
      >
        <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{currentOption.shortLabel}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform ${
            dropdownOpen ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {dropdownOpen && (
        <div
          role="listbox"
          aria-label="Language options"
          className="absolute end-0 mt-2 w-48 overflow-hidden rounded-2xl border border-[#E9DEC9] bg-white/95 p-1.5 shadow-xl shadow-[#1F1A14]/12 backdrop-blur-md"
        >
          {LANGUAGE_OPTIONS.map((option) => {
            const selected = option.code === language;
            return (
              <button
                key={option.code}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  setDropdownOpen(false);
                  onSelectLanguage(option.code);
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-start text-sm transition ${
                  selected
                    ? 'bg-[#F6ECCE] font-semibold text-[#1F1A14]'
                    : 'text-[#1F1A14] hover:bg-[#FBF8F3]'
                }`}
              >
                <span className="text-base leading-none" aria-hidden="true">
                  {option.flag}
                </span>
                <span className="flex-1 truncate">{option.nativeLabel}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
