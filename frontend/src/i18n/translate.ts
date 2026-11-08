import { defaultLocale, isLocale, type Locale } from './locales';
import fr from './dictionaries/fr.json';
import en from './dictionaries/en.json';
import es from './dictionaries/es.json';
import it from './dictionaries/it.json';
import de from './dictionaries/de.json';
import nl from './dictionaries/nl.json';
import ru from './dictionaries/ru.json';
import uk from './dictionaries/uk.json';
import bg from './dictionaries/bg.json';
import ro from './dictionaries/ro.json';
import hu from './dictionaries/hu.json';
import bs from './dictionaries/bs.json';
import sq from './dictionaries/sq.json';
import cs from './dictionaries/cs.json';
import sk from './dictionaries/sk.json';

type Dict = { [key: string]: Dict | string };

const dictionaries: Record<Locale, Dict> = { fr, en, es, it, de, nl, ru, uk, bg, ro, hu, bs, sq, cs, sk };

function lookup(dict: Dict, key: string): unknown {
  return key.split('.').reduce<unknown>(
    (node, part) => (node && typeof node === 'object' ? (node as Dict)[part] : undefined),
    dict,
  );
}

function interpolate(raw: string, vars?: Record<string, string | number>): string {
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/** Falls back to French, then to the raw key, so a missing translation never breaks the page. */
export function translate(locale: Locale, key: string, vars?: Record<string, string | number>): string {
  const value = lookup(dictionaries[locale], key) ?? lookup(dictionaries[defaultLocale], key);
  if (typeof value !== 'string') return key;
  return interpolate(value, vars);
}

export function getLocaleFromPath(pathname: string): Locale {
  const seg = pathname.split('/')[1] ?? '';
  return isLocale(seg) ? seg : defaultLocale;
}

/** Client-only helper: derives the locale from the current URL (no server/client mismatch for `client:only` islands). */
export function getLocale(): Locale {
  if (typeof window === 'undefined') return defaultLocale;
  return getLocaleFromPath(window.location.pathname);
}

/** Rewrites `pathname` (as returned by `window.location.pathname`) to point at `locale`, keeping the rest of the path. */
export function localizePath(pathname: string, locale: Locale): string {
  const current = getLocaleFromPath(pathname);
  const rest = current === defaultLocale ? pathname : pathname.slice(`/${current}`.length) || '/';
  return locale === defaultLocale ? rest : `/${locale}${rest === '/' ? '' : rest}`;
}
