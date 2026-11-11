import { defineMiddleware } from 'astro:middleware';
import { defaultLocale, isLocale } from './i18n/locales';

// Private spaces: without a refresh cookie there is no session, so the user
// is sent to the login page before any island renders (UX only, §6.2; the
// API remains the only authority).
// The catalogue and the "Découvrir" deck are public (ADR-023).
const privatePrefixes = ['/gerant/dashboard', '/pro/dashboard', '/independant/dashboard', '/admin', '/compte/mot-de-passe'];
const publicExceptions = new Set(['/admin/login']);
// `__Host-rt` in production; `rt` when COOKIE_SECURE=false (local http only).
const refreshCookies = ['__Host-rt', 'rt'];

export function isPrivate(path: string): boolean {
  if (publicExceptions.has(path)) return false;
  return privatePrefixes.some((p) => path === p || path.startsWith(`${p}/`));
}

export function loginFor(path: string): string {
  if (path.startsWith('/gerant')) return '/gerant/login';
  if (path.startsWith('/independant')) return '/independant/login';
  // `/profils` also starts with `/pro`: match the professional space exactly.
  if (path === '/pro' || path.startsWith('/pro/')) return '/pro/login';
  if (path.startsWith('/admin')) return '/admin/login';
  return '/gerant/login';
}

/** Splits a locale-prefixed path (e.g. `/en/gerant/dashboard`) into its prefix and the route below it. */
export function splitLocale(pathname: string): { prefix: string; rest: string } {
  const seg = pathname.split('/')[1] ?? '';
  if (isLocale(seg)) {
    const rest = pathname.slice(seg.length + 1) || '/';
    return { prefix: `/${seg}`, rest };
  }
  return { prefix: '', rest: pathname };
}

export const onRequest = defineMiddleware(async (ctx, next) => {
  const pathname = ctx.url.pathname;
  const { prefix, rest } = splitLocale(pathname);
  // Internal links are written unprefixed (`/decouvrir`): send visitors who
  // picked another language in the switcher back under their prefix.
  const preferred = ctx.cookies.get('os_locale')?.value ?? '';
  const isFile = /\.[a-z0-9]+$/i.test(pathname);
  if (!prefix && !isFile && ctx.request.method === 'GET' && isLocale(preferred) && preferred !== defaultLocale) {
    return ctx.redirect(`/${preferred}${pathname === '/' ? '' : pathname}${ctx.url.search}`, 302);
  }
  // Former client space (ADR-023): the deck and the favorites are public now.
  if (rest === '/client' || rest.startsWith('/client/')) {
    return ctx.redirect(`${prefix}${rest === '/client/espace' ? '/favoris' : '/decouvrir'}`, 301);
  }
  if (isPrivate(rest) && !refreshCookies.some((c) => ctx.cookies.has(c))) {
    return ctx.redirect(`${prefix}${loginFor(rest)}?next=${encodeURIComponent(pathname)}`);
  }
  ctx.locals.locale = prefix ? (prefix.slice(1) as App.Locals['locale']) : defaultLocale;
  ctx.locals.routePath = rest;
  // Pages exist once, unprefixed: `/de/decouvrir` is served by `decouvrir.astro`.
  // The browser keeps the prefixed URL, which is what client islands read.
  const res = await (prefix ? next(new URL(`${rest}${ctx.url.search}`, ctx.url)) : next());
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('Referrer-Policy', res.headers.get('Referrer-Policy') ?? 'strict-origin-when-cross-origin');
  res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  if (isPrivate(rest)) res.headers.set('Cache-Control', 'no-store');
  return res;
});
