import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, IconButton, Input } from '@chakra-ui/react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { config } from '@fortawesome/fontawesome-svg-core';
import '@fortawesome/fontawesome-svg-core/styles.css';
import { faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons';
import { api } from '../lib/api/client';
import { filtersToQuery, loadFilters } from '../features/client/DeckFilters';
import type { components } from '../lib/api/schema';
import { defaultLocale, type Locale } from '../i18n/locales';
import { translate } from '../i18n/translate';
import { useLocationCounts } from '../lib/locations';

// Le CSS est importé ci-dessus : on évite l'injection automatique (icônes géantes au premier rendu SSR).
config.autoAddCss = false;

type Region = components['schemas']['Region'];
interface Commune {
  id: string;
  name: string;
  postal_code: string;
  insee_code: string;
  departement?: Region;
}
interface Target {
  city: string;
  commune?: string;
}

const communeLabel = (c: Commune) => `${c.name} (${c.postal_code})`;
const searchCommunes = (q: string, signal?: AbortSignal) =>
  api<{ items: Commune[] }>(`/communes?q=${encodeURIComponent(q)}`, { auth: false, signal });

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * Navbar search by département ("Paris", "75", "paris (75)"…) or by city
 * ("Colombes", "92700"). Suggestions come from GET /regions and GET /communes,
 * with the number of profiles of each (GET /locations); submitting opens
 * /decouvrir?city=<département>[&commune=<INSEE>], keeping the other filters.
 */
export default function SearchBar({ locale = defaultLocale }: { locale?: Locale } = {}) {
  const t = (key: string, vars?: Record<string, string | number>) => translate(locale, key, vars);
  // Starts empty on the server and on hydration, then picks up ?city=.
  const [text, setText] = useState('');
  // On mobile/tablet the input is collapsed behind a round search button.
  const [mobileOpen, setMobileOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (mobileOpen) inputRef.current?.focus();
  }, [mobileOpen]);
  useEffect(() => {
    const qs = new URLSearchParams(window.location.search);
    setText(qs.get('commune') ?? qs.get('city') ?? '');
  }, []);
  const counts = useLocationCounts();
  const [notFound, setNotFound] = useState(false);
  const regions = useQuery({
    queryKey: ['regions'],
    queryFn: ({ signal }) => api<{ items: Region[] }>('/regions', { auth: false, signal }),
    staleTime: 3_600_000,
  });
  const cities = useMemo(
    () => (regions.data?.items ?? []).filter((r) => r.kind === 'CITY' && r.is_active),
    [regions.data],
  );
  // Once loaded, show the name of the commune or département the URL points at.
  const fromSlug = cities.find((c) => c.slug === text) ?? counts.byCommune.get(text);
  const shown = fromSlug?.name ?? text;

  // City suggestions, once typing pauses (département names are already local).
  const [query, setQuery] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setQuery(shown.trim()), 250);
    return () => clearTimeout(id);
  }, [shown]);
  const communes = useQuery({
    queryKey: ['communes', query],
    queryFn: ({ signal }) => searchCommunes(query, signal),
    enabled: query.length >= 2 && !fromSlug,
    staleTime: 3_600_000,
  });

  const exactDepartement = (q: string): Region | undefined => {
    const code = q.match(/^\d{1,2}[ab]?$|^97\d$/)?.[0]?.padStart(2, '0');
    return (
      cities.find((c) => norm(c.name) === q || c.slug === q || norm(c.name).replace(/\s*\(.*\)$/, '') === q) ??
      (code ? cities.find((c) => c.slug.startsWith(`${code}-`)) : undefined)
    );
  };
  const fuzzyDepartement = (q: string): Region | undefined =>
    cities.find((c) => norm(c.name).startsWith(q)) ?? cities.find((c) => norm(c.name).includes(q));

  const toCommune = (c: Commune | undefined): Target | undefined =>
    c?.departement ? { city: c.departement.slug, commune: c.insee_code } : undefined;

  // Département first ("Paris", "92"), then a city ("Colombes", "92700",
  // "Colombes (92700)"), then a partial département name.
  const find = async (raw: string): Promise<Target | undefined> => {
    const q = norm(raw);
    if (!q) return undefined;
    const dep = exactDepartement(q);
    if (dep) return { city: dep.slug };
    const picked = (communes.data?.items ?? []).find((c) => norm(communeLabel(c)) === q);
    if (picked?.departement) return toCommune(picked);
    const name = raw.replace(/\s*\(\d{5}\)\s*$/, '').trim();
    let found: Commune[] = [];
    try {
      found = (await searchCommunes(/^\d{5}$/.test(q) ? q : name)).items;
    } catch {
      // Network error: fall back to the local département list.
    }
    const exact = found.find((c) => norm(c.name) === norm(name) || c.postal_code === q);
    const fuzzy = fuzzyDepartement(q);
    return toCommune(exact) ?? (fuzzy ? { city: fuzzy.slug } : toCommune(found[0]));
  };

  const countLabel = (n: number | undefined) => (counts.loaded ? t('filters.profileCount', { count: n ?? 0 }) : undefined);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const q = shown.trim();
    const qs = filtersToQuery({ ...loadFilters(), city: undefined, commune: undefined });
    if (!q) {
      window.location.href = qs ? `/decouvrir?${qs}` : '/decouvrir';
      return;
    }
    const target = await find(q);
    if (!target) {
      setNotFound(true);
      return;
    }
    window.location.href = `/decouvrir?${filtersToQuery({ ...loadFilters(), city: target.city, commune: target.commune })}`;
    setMobileOpen(false);
  };

  return (
    <>
      <IconButton
        type="button"
        aria-label={t('nav.searchButtonAriaLabel')}
        onClick={() => setMobileOpen(true)}
        size="sm"
        variant="outline"
        borderRadius="full"
        display={{ base: mobileOpen ? 'none' : 'inline-flex', lg: 'none' }}
      >
        <FontAwesomeIcon icon={faMagnifyingGlass} />
      </IconButton>
      <Box
        as="form"
        role="search"
        onSubmit={submit}
        flex="1"
        minW="0"
        maxW={{ base: 'none', lg: '420px' }}
        display={{ base: mobileOpen ? 'flex' : 'none', lg: 'flex' }}
        alignItems="center"
        gap="2"
        position={{ base: 'fixed', lg: 'static' }}
        top={{ base: 0, lg: 'auto' }}
        left={{ base: 0, lg: 'auto' }}
        right={{ base: 0, lg: 'auto' }}
        h={{ base: '16', lg: 'auto' }}
        px={{ base: '5', lg: '0' }}
        bg={{ base: 'rgba(12, 15, 20, 0.97)', lg: 'transparent' }}
        zIndex={{ base: 20, lg: 'auto' }}
      >
        <Input
          ref={inputRef}
          size="sm"
          type="search"
          name="ville"
          list="os-search-cities"
          placeholder={t('nav.searchPlaceholder')}
          aria-label={t('nav.searchAriaLabel')}
          aria-invalid={notFound || undefined}
          title={notFound ? t('nav.searchNotFoundTitle') : undefined}
          borderRadius="full"
          bg="bg.subtle"
          flex="1"
          minW="0"
          value={shown}
          onChange={(e) => {
            setText(e.target.value);
            setNotFound(false);
          }}
        />
        <IconButton
          type="button"
          aria-label={t('nav.searchCloseAriaLabel')}
          onClick={() => setMobileOpen(false)}
          size="sm"
          variant="ghost"
          borderRadius="full"
          display={{ base: 'inline-flex', lg: 'none' }}
        >
          <FontAwesomeIcon icon={faXmark} />
        </IconButton>
        <datalist id="os-search-cities">
          {(communes.data?.items ?? []).map((c) => (
            <option key={c.id} value={communeLabel(c)} label={countLabel(counts.byCommune.get(c.insee_code)?.count)} />
          ))}
          {cities.map((c) => <option key={c.id} value={c.name} label={countLabel(counts.byDepartement.get(c.slug))} />)}
        </datalist>
        <Box as="span" className="visually-hidden" aria-live="polite">
          {notFound ? t('nav.searchNotFoundAnnounce') : ''}
        </Box>
      </Box>
    </>
  );
}
