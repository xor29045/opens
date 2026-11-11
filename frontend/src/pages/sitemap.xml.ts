import type { APIRoute } from 'astro';
import { defaultLocale, locales } from '../i18n/locales';
import { localizedUrl, siteOrigin } from '../lib/seo';

// Indexable pages only: profiles and establishments are deliberately noindex,
// and private spaces, login and favorites pages are not meant for search.
const routes = ['/', '/decouvrir', '/legal/mentions', '/legal/cgu', '/legal/cgv', '/legal/dpa', '/legal/confidentialite'];

export const GET: APIRoute = ({ url }) => {
  const origin = siteOrigin(url.origin);
  const alternates = (path: string) =>
    [
      ...locales.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${localizedUrl(origin, l, path)}"/>`),
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${localizedUrl(origin, defaultLocale, path)}"/>`,
    ].join('\n');
  const entries = routes.flatMap((path) =>
    locales.map((l) => `  <url>\n    <loc>${localizedUrl(origin, l, path)}</loc>\n${alternates(path)}\n  </url>`),
  );
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>
`;
  return new Response(body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
};
