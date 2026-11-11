import { useEffect, useState, type MouseEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, Checkbox, Field, Grid, Input, Text } from '@chakra-ui/react';
import { Section } from '../../components/ui';
import { api } from '../../lib/api/client';
import { useT } from '../../i18n/useT';
import type { components } from '../../lib/api/schema';
import { profileBase, type Profile } from './profileApi';

type Region = components['schemas']['Region'];
export interface Commune {
  id: string;
  name: string;
  postal_code: string;
  departement?: Region;
  region?: Region;
}
type Establishment = components['schemas']['Establishment'] & { commune?: Commune | null };
type ProfileWithLocation = Profile & {
  location?: { commune: Commune | null; departement: Region | null; region: Region | null; address: string | null; address_public: boolean };
};

/** `text` is what is typed in the city field; `commune` is set once picked in the list. */
export interface LocationValue {
  commune: Commune | null;
  text: string;
  address: string;
  addressPublic: boolean;
}

const establishmentBase = '/professional/me/establishment';
const label = (c: Commune) => `${c.name} (${c.postal_code})`;

const fromCommune = (commune: Commune | null, address: string | null | undefined, addressPublic: boolean): LocationValue =>
  ({ commune, text: commune ? label(commune) : '', address: address ?? '', addressPublic });

/** Typed but not picked from the list: cannot be saved. */
export const locationPending = (v: LocationValue) => !!v.text.trim() && !v.commune;

export const sameLocation = (a: LocationValue, b: LocationValue) =>
  (a.commune?.id ?? null) === (b.commune?.id ?? null) && a.address.trim() === b.address.trim() && a.addressPublic === b.addressPublic;

export const locationBody = (v: LocationValue) =>
  ({ commune_id: v.commune?.id ?? null, address: v.address.trim() || null, address_public: v.addressPublic });

/**
 * Where a profile's location lives: an independent's establishment, or the
 * own location of a house's professional (edited by herself or her manager).
 */
export function useLocationSource(mode: 'manager' | 'professional', id: string | undefined, independent: boolean, profile: Profile) {
  const ownEstablishment = mode === 'professional' && independent;
  const est = useQuery({
    queryKey: ['manager', 'establishment'],
    queryFn: ({ signal }) => api<Establishment>(establishmentBase, { signal }),
    enabled: ownEstablishment,
  });
  if (ownEstablishment) {
    const e = est.data;
    return {
      saveUrl: `${establishmentBase}/location`,
      hint: 'location.hint',
      initial: e ? fromCommune(e.commune ? { ...e.commune, departement: e.city ?? undefined, region: e.region ?? undefined } : null, e.address, e.address_public) : null,
    };
  }
  const loc = (profile as ProfileWithLocation).location;
  return {
    saveUrl: `${profileBase(mode, id)}/location`,
    hint: 'location.hintHouse',
    initial: fromCommune(loc?.commune ? { ...loc.commune, departement: loc.departement ?? undefined, region: loc.region ?? undefined } : null,
      loc?.address, loc?.address_public ?? false),
  };
}

/** City (with suggestions), département derived from it, address. */
export function LocationSection({ hint, value, onChange, error }: {
  hint: string; value: LocationValue; onChange: (v: LocationValue) => void; error?: string | null;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { commune, text } = value;

  // Debounced: one request once typing pauses.
  useEffect(() => {
    const id = setTimeout(() => setQuery(text.trim()), 250);
    return () => clearTimeout(id);
  }, [text]);
  const search = useQuery({
    queryKey: ['communes', query],
    queryFn: ({ signal }) => api<{ items: Commune[] }>(`/communes?q=${encodeURIComponent(query)}`, { auth: false, signal }),
    enabled: open && query.length >= 2 && (!commune || query !== label(commune)),
    staleTime: 3_600_000,
  });
  const results = search.data?.items ?? [];

  const pick = (c: Commune) => {
    onChange({ ...value, commune: c, text: label(c) });
    setOpen(false);
  };

  return (
    <Section title={t('location.title')}>
      <Text fontSize="sm" color="fg.muted" mb="3">{t(hint)}</Text>
      <Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap="4">
        <Field.Root position="relative" invalid={!!error}>
          <Field.Label>{t('location.cityLabel')}</Field.Label>
          <Input
            value={text}
            placeholder={t('location.cityPlaceholder')}
            autoComplete="off"
            role="combobox"
            aria-expanded={open && results.length > 0}
            aria-controls="os-commune-list"
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onChange={(e) => {
              onChange({ ...value, text: e.target.value, commune: null });
              setOpen(true);
            }}
          />
          {open && results.length > 0 && (
            <Box id="os-commune-list" role="listbox" position="absolute" top="100%" left="0" right="0" zIndex="dropdown" mt="1"
              bg="bg" borderWidth="1px" borderColor="border" borderRadius="md" boxShadow="lg" maxH="64" overflowY="auto">
              {results.map((c) => (
                <Box key={c.id} as="button" role="option" display="block" w="full" textAlign="left" px="3" py="2" fontSize="sm"
                  _hover={{ bg: 'bg.muted' }} onMouseDown={(e: MouseEvent) => e.preventDefault()} onClick={() => pick(c)}>
                  {label(c)}
                  {c.departement && <Text as="span" color="fg.muted"> — {c.departement.name}</Text>}
                </Box>
              ))}
            </Box>
          )}
          {open && query.length >= 2 && !commune && search.isSuccess && results.length === 0 && (
            <Field.HelperText>{t('location.noResult')}</Field.HelperText>
          )}
          {error ? <Field.ErrorText>{error}</Field.ErrorText> : locationPending(value) && <Field.HelperText>{t('location.pickFromList')}</Field.HelperText>}
        </Field.Root>
        <Field.Root>
          <Field.Label>{t('location.departementLabel')}</Field.Label>
          <Input value={commune?.departement?.name ?? ''} placeholder={t('location.departementPlaceholder')} readOnly tabIndex={-1} bg="bg.muted" />
        </Field.Root>
        <Field.Root gridColumn={{ md: 'span 2' }}>
          <Field.Label>{t('location.addressLabel')}</Field.Label>
          <Input value={value.address} onChange={(e) => onChange({ ...value, address: e.target.value })} maxLength={300} />
        </Field.Root>
      </Grid>
      <Checkbox.Root mt="3" checked={value.addressPublic} onCheckedChange={(d) => onChange({ ...value, addressPublic: d.checked === true })}>
        <Checkbox.HiddenInput />
        <Checkbox.Control />
        <Checkbox.Label>{t('location.addressPublicLabel')}</Checkbox.Label>
      </Checkbox.Root>
    </Section>
  );
}
