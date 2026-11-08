export const defaultLocale = 'fr' as const;

/** Western languages first, then the Eastern-European set requested for this rollout. */
export const locales = [
  'fr', 'en', 'es', 'it', 'de', 'nl',
  'ru', 'uk', 'bg', 'ro', 'hu', 'bs', 'sq', 'cs', 'sk',
] as const;

export type Locale = (typeof locales)[number];

export const localeNames: Record<Locale, string> = {
  fr: 'Français',
  en: 'English',
  es: 'Español',
  it: 'Italiano',
  de: 'Deutsch',
  nl: 'Nederlands',
  ru: 'Русский',
  uk: 'Українська',
  bg: 'Български',
  ro: 'Română',
  hu: 'Magyar',
  bs: 'Bosanski',
  sq: 'Shqip',
  cs: 'Čeština',
  sk: 'Slovenčina',
};

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}
