import { useMemo } from 'react';
import { getLocale, translate } from './translate';
import type { Locale } from './locales';

export type TFunction = (key: string, vars?: Record<string, string | number>) => string;

/**
 * For `client:only` islands: safe to call at render time, there is no SSR
 * pass to mismatch against. Components mounted `client:load` must receive
 * their locale as a prop from Astro instead (see `PublicNavbar`).
 */
export function useT(locale?: Locale): TFunction {
  const resolved = locale ?? getLocale();
  return useMemo(() => (key: string, vars?: Record<string, string | number>) => translate(resolved, key, vars), [resolved]);
}

export function useLocale(): Locale {
  return getLocale();
}
