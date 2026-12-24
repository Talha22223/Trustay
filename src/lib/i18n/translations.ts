import { CORE_LOCALES } from '@/lib/i18n/locales/core';
import { EAST_ASIA_LOCALES } from '@/lib/i18n/locales/east-asia';
import { EUROPE_EAST_TR_LOCALES } from '@/lib/i18n/locales/europe-east-tr';
import { EUROPE_WEST_LOCALES } from '@/lib/i18n/locales/europe-west';
import { MIDDLE_EAST_SOUTH_ASIA_LOCALES } from '@/lib/i18n/locales/middle-east-south-asia';
import type {
  LanguageOption,
  QuickActionCopy,
  TranslationDictionary,
} from '@/lib/i18n/types';
import type { Language } from '@/types/domain';

export type { LanguageOption, QuickActionCopy, TranslationDictionary };

export const RTL_LANGUAGES: ReadonlySet<Language> = new Set(['ar', 'ur', 'fa']);

export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { code: 'en', shortLabel: 'EN', englishName: 'English', nativeLabel: 'English', flag: '🇬🇧', dir: 'ltr' },
  { code: 'ar', shortLabel: 'AR', englishName: 'Arabic', nativeLabel: 'العربية', flag: '🇦🇪', dir: 'rtl' },
  { code: 'hi', shortLabel: 'HI', englishName: 'Hindi', nativeLabel: 'हिन्दी', flag: '🇮🇳', dir: 'ltr' },
  { code: 'ru', shortLabel: 'RU', englishName: 'Russian', nativeLabel: 'Русский', flag: '🇷🇺', dir: 'ltr' },
  { code: 'fr', shortLabel: 'FR', englishName: 'French', nativeLabel: 'Français', flag: '🇫🇷', dir: 'ltr' },
  { code: 'zh', shortLabel: 'ZH', englishName: 'Chinese (Mandarin)', nativeLabel: '简体中文', flag: '🇨🇳', dir: 'ltr' },
  { code: 'de', shortLabel: 'DE', englishName: 'German', nativeLabel: 'Deutsch', flag: '🇩🇪', dir: 'ltr' },
  { code: 'ur', shortLabel: 'UR', englishName: 'Urdu', nativeLabel: 'اردو', flag: '🇵🇰', dir: 'rtl' },
  { code: 'es', shortLabel: 'ES', englishName: 'Spanish', nativeLabel: 'Español', flag: '🇪🇸', dir: 'ltr' },
  { code: 'it', shortLabel: 'IT', englishName: 'Italian', nativeLabel: 'Italiano', flag: '🇮🇹', dir: 'ltr' },
  { code: 'pt', shortLabel: 'PT', englishName: 'Portuguese', nativeLabel: 'Português', flag: '🇵🇹', dir: 'ltr' },
  { code: 'tr', shortLabel: 'TR', englishName: 'Turkish', nativeLabel: 'Türkçe', flag: '🇹🇷', dir: 'ltr' },
  { code: 'fa', shortLabel: 'FA', englishName: 'Persian', nativeLabel: 'فارسی', flag: '🇮🇷', dir: 'rtl' },
  { code: 'tl', shortLabel: 'TL', englishName: 'Tagalog', nativeLabel: 'Tagalog', flag: '🇵🇭', dir: 'ltr' },
  { code: 'bn', shortLabel: 'BN', englishName: 'Bengali', nativeLabel: 'বাংলা', flag: '🇧🇩', dir: 'ltr' },
  { code: 'nl', shortLabel: 'NL', englishName: 'Dutch', nativeLabel: 'Nederlands', flag: '🇳🇱', dir: 'ltr' },
  { code: 'ko', shortLabel: 'KO', englishName: 'Korean', nativeLabel: '한국어', flag: '🇰🇷', dir: 'ltr' },
  { code: 'ja', shortLabel: 'JA', englishName: 'Japanese', nativeLabel: '日本語', flag: '🇯🇵', dir: 'ltr' },
  { code: 'pl', shortLabel: 'PL', englishName: 'Polish', nativeLabel: 'Polski', flag: '🇵🇱', dir: 'ltr' },
  { code: 'uk', shortLabel: 'UK', englishName: 'Ukrainian', nativeLabel: 'Українська', flag: '🇺🇦', dir: 'ltr' },
];

export const TRANSLATIONS: Record<Language, TranslationDictionary> = {
  ...CORE_LOCALES,
  ...EUROPE_WEST_LOCALES,
  ...EUROPE_EAST_TR_LOCALES,
  ...MIDDLE_EAST_SOUTH_ASIA_LOCALES,
  ...EAST_ASIA_LOCALES,
};

export function getDirection(lang: Language): 'ltr' | 'rtl' {
  return RTL_LANGUAGES.has(lang) ? 'rtl' : 'ltr';
}
