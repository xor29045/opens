import type { APIRoute } from 'astro';
import { locales } from '../i18n/locales';
import { siteOrigin } from '../lib/seo';

const privatePaths = ['/admin', '/gerant/dashboard', '/pro/dashboard', '/independant/dashboard', '/compte', '/favoris'];

export const GET: APIRoute = ({ url }) => {
  const prefixes = ['', ...locales.filter((l) => l !== 'fr').map((l) => `/${l}`)];
  const disallow = prefixes.flatMap((p) => privatePaths.map((path) => `Disallow: ${p}${path}`));
  const body = ['User-agent: *', 'Disallow: /api/', ...disallow, '', `Sitemap: ${siteOrigin(url.origin)}/sitemap.xml`, ''].join('\n');
  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
};
