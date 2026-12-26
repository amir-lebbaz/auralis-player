import { useCallback } from 'react';
import type { AppLocale } from '../types/library';
import { translations, type TranslationKey } from './translations';

export function applyLocaleDirection(locale: AppLocale): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dir = locale === 'ar' ? 'rtl' : 'ltr';
  root.lang = locale;
}

export function translate(locale: AppLocale, key: TranslationKey): string {
  const dict = translations[locale] ?? translations.en;
  return dict[key] ?? translations.en[key] ?? key;
}

export function useI18n(locale: AppLocale = 'en') {
  const t = useCallback(
    (key: TranslationKey): string => translate(locale, key),
    [locale]
  );

  const isRTL = locale === 'ar';

  return {
    t,
    locale,
    isRTL,
    dir: isRTL ? ('rtl' as const) : ('ltr' as const),
  };
}
