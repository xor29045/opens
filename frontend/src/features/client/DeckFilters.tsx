import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, Button, Field, Grid, HStack, Input, NativeSelect, Stack, Text, Wrap } from '@chakra-ui/react';
import { api } from '../../lib/api/client';
import { eyeColors, genders, hairColors, skinTones } from '../../lib/attributes';
import { RoseIcon } from '../../components/Rose';
import type { components } from '../../lib/api/schema';
import { useT } from '../../i18n/useT';
import { countSuffix, useLocationCounts } from '../../lib/locations';

// `commune` (INSEE code) is declared here until schema.d.ts is regenerated.
export type Filters = components['schemas']['DiscoverFilters'] & { commune?: string };
type Region = components['schemas']['Region'];
type ListKey = 'gender' | 'hair_color' | 'eye_color' | 'skin_tone';
type RangeKey = 'age' | 'height' | 'price';

const KEY = 'os-deck-filters-v1';

// The filters are remembered in this browser, like the likes (ADR-023).
export function loadFilters(): Filters {
  if (typeof window === 'undefined') return {};
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? (v as Filters) : {};
  } catch {
    return {};
  }
}

export function saveFilters(f: Filters) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(f));
  } catch {
    // Storage unavailable: the filters last for this visit.
  }
}

// The filters also live in the URL of /decouvrir (?city=92-hauts-de-seine&commune=92025&gender=F…)
// so the navbar search and shared links land on a filtered deck. List keys
// repeat (?gender=F&gender=M); range keys are integers.
const QUERY_LISTS = ['gender', 'hair_color', 'eye_color', 'skin_tone'] as const;
const QUERY_NUMS = ['age_min', 'age_max', 'height_min', 'height_max', 'price_min', 'price_max'] as const;

/** Filters read from a query string, or null when it carries none. */
export function filtersFromQuery(qs: URLSearchParams): Filters | null {
  const f: Record<string, unknown> = {};
  const city = qs.get('city');
  if (city) f.city = city;
  const commune = qs.get('commune');
  if (commune) f.commune = commune;
  for (const k of QUERY_LISTS) {
    const v = qs.getAll(k).filter(Boolean);
    if (v.length) f[k] = v;
  }
  for (const k of QUERY_NUMS) {
    const n = Number.parseInt(qs.get(k) ?? '', 10);
    if (Number.isFinite(n) && n > 0) f[k] = n;
  }
  return Object.keys(f).length ? (f as Filters) : null;
}

/** Query string (without "?") describing the filters; empty when none. */
export function filtersToQuery(f: Filters): string {
  const c = compact(f);
  const qs = new URLSearchParams();
  if (c.city) qs.set('city', c.city);
  if (c.commune) qs.set('commune', c.commune);
  for (const k of QUERY_LISTS) for (const v of c[k] ?? []) qs.append(k, v);
  for (const k of QUERY_NUMS) if (c[k]) qs.set(k, String(c[k]));
  return qs.toString();
}

/** Removes empty values so the request and the counter stay clean. */
export function compact(f: Filters): Filters {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(f)) {
    if (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && v !== '' && v !== 0) out[k] = v;
  }
  return out as Filters;
}

export function countFilters(f: Filters): number {
  const c = compact(f);
  const ranges = (['age', 'height', 'price'] as const).filter((r) => c[`${r}_min`] || c[`${r}_max`]).length;
  return ranges + (['city', 'commune', 'gender', 'hair_color', 'eye_color', 'skin_tone'] as const).filter((k) => k in c).length;
}

const lists: { key: ListKey; labelKey: string; options: [string, string][] }[] = [
  { key: 'gender', labelKey: 'filters.genderLabel', options: genders },
  { key: 'hair_color', labelKey: 'filters.hairLabel', options: hairColors },
  { key: 'eye_color', labelKey: 'filters.eyeLabel', options: eyeColors },
  { key: 'skin_tone', labelKey: 'filters.skinLabel', options: skinTones },
];

const ranges: { key: RangeKey; labelKey: string; unitKey: string; min: number; max: number }[] = [
  { key: 'age', labelKey: 'filters.ageLabel', unitKey: 'filters.ansUnit', min: 18, max: 99 },
  { key: 'height', labelKey: 'filters.heightLabel', unitKey: 'filters.cmUnit', min: 120, max: 230 },
  { key: 'price', labelKey: 'filters.priceLabel', unitKey: 'filters.rosesUnit', min: 0, max: 100000 },
];

export default function DeckFilters({ value, onApply }: { value: Filters; onApply: (f: Filters) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Filters>(value);
  const regions = useQuery({
    queryKey: ['regions'],
    queryFn: ({ signal }) => api<{ items: Region[] }>('/regions', { auth: false, signal }),
    staleTime: 3_600_000,
  });
  const cities = (regions.data?.items ?? []).filter((r) => r.kind === 'CITY' && r.is_active).sort((a, b) => a.slug.localeCompare(b.slug, 'fr', { numeric: true }));
  const active = countFilters(value);
  const counts = useLocationCounts();
  // Only cities with at least one profile, within the chosen département.
  const communes = counts.communes.filter((c) => !draft.city || c.departement_slug === draft.city);

  const toggle = (key: ListKey, v: string) => {
    const cur = draft[key] ?? [];
    setDraft({ ...draft, [key]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] });
  };
  const setNum = (k: `${RangeKey}_${'min' | 'max'}`, raw: string) => {
    const n = raw === '' ? undefined : Math.max(0, Math.trunc(Number(raw)));
    setDraft({ ...draft, [k]: Number.isFinite(n) ? n : undefined });
  };
  const apply = (e: FormEvent) => {
    e.preventDefault();
    onApply(compact(draft));
    setOpen(false);
  };
  const reset = () => {
    setDraft({});
    onApply({});
    setOpen(false);
  };

  return (
    <Box w="full" maxW="560px">
      <HStack justify="center" gap="2">
        <Button size="sm" variant={active ? 'solid' : 'outline'} colorPalette="brand" onClick={() => { setDraft(value); setOpen(!open); }}
          aria-expanded={open} aria-controls="deck-filters">
          {open ? t('filters.closeFilters') : active ? t('filters.filtersWithCount', { count: active }) : t('filters.filtersButton')}
        </Button>
        {active > 0 && !open && <Button size="sm" variant="ghost" onClick={reset}>{t('filters.clearButton')}</Button>}
      </HStack>
      {open && (
        <Box as="form" id="deck-filters" onSubmit={apply} mt="3" p="4" borderWidth="1px" borderColor="border" borderRadius="xl" bg="bg.subtle">
          <Stack gap="4">
            <Field.Root>
              <Field.Label>{t('filters.department')}</Field.Label>
              <NativeSelect.Root size="sm" disabled={regions.isPending}>
                <NativeSelect.Field value={draft.city ?? ''} onChange={(e) => {
                  const city = e.target.value || undefined;
                  const keep = draft.commune && counts.byCommune.get(draft.commune)?.departement_slug === city;
                  setDraft({ ...draft, city, commune: keep ? draft.commune : undefined });
                }}>
                  <option value="">{t('filters.allDepartments')}</option>
                  {cities.map((c) => <option key={c.id} value={c.slug}>{c.name}{countSuffix(counts.byDepartement.get(c.slug), counts.loaded)}</option>)}
                </NativeSelect.Field>
              </NativeSelect.Root>
            </Field.Root>
            <Field.Root>
              <Field.Label>{t('filters.communeLabel')}</Field.Label>
              <NativeSelect.Root size="sm" disabled={!counts.loaded || communes.length === 0}>
                <NativeSelect.Field value={draft.commune ?? ''} onChange={(e) => {
                  const commune = e.target.value || undefined;
                  const city = commune ? counts.byCommune.get(commune)?.departement_slug : draft.city;
                  setDraft({ ...draft, commune, city });
                }}>
                  <option value="">{t('filters.allCommunes')}</option>
                  {communes.map((c) => <option key={c.insee_code} value={c.insee_code}>{c.name}{countSuffix(c.count, true)}</option>)}
                </NativeSelect.Field>
              </NativeSelect.Root>
            </Field.Root>
            {lists.map((l) => (
              <Box key={l.key} role="group" aria-label={t(l.labelKey)}>
                <Text fontSize="sm" fontWeight="medium" mb="1.5">{t(l.labelKey)}</Text>
                <Wrap gap="1.5">
                  {l.options.map(([v, label]) => {
                    const on = (draft[l.key] ?? []).includes(v);
                    return (
                      <Button key={v} size="xs" borderRadius="full" variant={on ? 'solid' : 'outline'} colorPalette={on ? 'brand' : 'gray'}
                        aria-pressed={on} onClick={() => toggle(l.key, v)}>
                        {label}
                      </Button>
                    );
                  })}
                </Wrap>
              </Box>
            ))}
            <Grid templateColumns={{ base: '1fr', sm: 'repeat(3, 1fr)' }} gap="3">
              {ranges.map((r) => (
                <Box key={r.key} role="group" aria-label={`${t(r.labelKey)} (${t(r.unitKey)})`}>
                  <Text fontSize="sm" fontWeight="medium" mb="1.5">
                    {t(r.labelKey)} ({t(r.unitKey)}{r.key === 'price' && <> <RoseIcon /></>})
                  </Text>
                  <HStack gap="1.5">
                    <Input size="sm" type="number" inputMode="numeric" placeholder={t('filters.min')} min={r.min} max={r.max} aria-label={t('filters.minAriaLabel', { label: t(r.labelKey) })}
                      value={draft[`${r.key}_min`] ?? ''} onChange={(e) => setNum(`${r.key}_min`, e.target.value)} />
                    <Text color="fg.muted">–</Text>
                    <Input size="sm" type="number" inputMode="numeric" placeholder={t('filters.max')} min={r.min} max={r.max} aria-label={t('filters.maxAriaLabel', { label: t(r.labelKey) })}
                      value={draft[`${r.key}_max`] ?? ''} onChange={(e) => setNum(`${r.key}_max`, e.target.value)} />
                  </HStack>
                </Box>
              ))}
            </Grid>
            <HStack justify="flex-end" gap="2">
              <Button size="sm" variant="ghost" onClick={reset}>{t('filters.resetButton')}</Button>
              <Button size="sm" type="submit" colorPalette="brand">{t('filters.applyButton')}</Button>
            </HStack>
          </Stack>
        </Box>
      )}
    </Box>
  );
}
