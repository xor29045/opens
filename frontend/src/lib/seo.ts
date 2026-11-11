import { defaultLocale, type Locale } from '../i18n/locales';

/** Absolute public origin. `SITE_URL` in production (behind Caddy), else the request origin. */
export function siteOrigin(requestOrigin: string): string {
  return (process.env.SITE_URL || requestOrigin).replace(/\/+$/, '');
}

/** Absolute URL of `path` (unprefixed route, e.g. `/decouvrir`) in `locale`. */
export function localizedUrl(origin: string, locale: Locale, path: string): string {
  if (locale === defaultLocale) return `${origin}${path}`;
  return `${origin}/${locale}${path === '/' ? '' : path}`;
}
