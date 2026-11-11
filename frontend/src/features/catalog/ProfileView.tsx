import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Badge, Box, Button, Grid, HStack, Heading, Link, List, Stack, Text, Image, Table } from '@chakra-ui/react';
import Providers from '../../components/Providers';
import { Section } from '../../components/ui';
import { QueryBlock } from '../dashboard/shared';
import { useStore } from '@nanostores/react';
import { forget, like, likesAtom } from '../../lib/likes';
import { api } from '../../lib/api/client';
import { bodyTypes, eyeColors, genders, hairColors, labelOf, skinTones } from '../../lib/attributes';
import { contactHref, contactLabels, type PublicProfile } from './types';
import { Roses } from '../../components/Rose';
import { useT } from '../../i18n/useT';

function Details({ p }: { p: PublicProfile }) {
  const t = useT();
  const attrs = p.extra_attributes as Record<string, string>;
  const rows: [string, string | null | undefined][] = [
    [t('profile.ageLabel'), p.age ? t('profile.ageValue', { age: p.age }) : null],
    [t('profile.genderLabel'), labelOf(genders, attrs.gender)],
    [t('profile.heightLabel'), p.height_cm ? t('profile.heightValue', { height: p.height_cm }) : null],
    [t('profile.weightLabel'), p.weight_kg ? t('profile.weightValue', { weight: p.weight_kg }) : null],
    [t('profile.hairLabel'), labelOf(hairColors, p.hair_color)],
    [t('profile.eyesLabel'), labelOf(eyeColors, p.eye_color)],
    [t('profile.skinLabel'), labelOf(skinTones, attrs.skin_tone)],
    [t('profile.bodyTypeLabel'), labelOf(bodyTypes, p.body_type)],
    [t('profile.languagesLabel'), p.languages.length ? p.languages.join(', ') : null],
  ];
  return (
    <Table.Root size="sm" variant="outline">
      <Table.Body>
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <Table.Row key={k}>
              <Table.Cell fontWeight="medium" w="40">{k}</Table.Cell>
              <Table.Cell>{v}</Table.Cell>
            </Table.Row>
          ))}
      </Table.Body>
    </Table.Root>
  );
}

// Likes are kept in this browser (ADR-023), shared with the "Découvrir" deck.
function FavoriteButton({ p }: { p: PublicProfile }) {
  const t = useT();
  const { liked } = useStore(likesAtom);
  const added = liked.some((l) => l.id === p.id);
  const toggle = () => {
    if (added) forget(p.id);
    else like({ id: p.id, slug: p.slug, display_name: p.display_name, establishment_name: p.establishment.display_name,
      city: p.establishment.city?.name ?? null, photo: p.photos[0]?.url ?? null });
  };
  return (
    <Button variant={added ? 'solid' : 'outline'} colorPalette="brand" size="sm" alignSelf="flex-start" onClick={toggle}
      aria-pressed={added} aria-label={t(added ? 'profile.removeFavoriteAriaLabel' : 'profile.addFavoriteAriaLabel', { name: p.display_name })}>
      {added ? t('profile.inFavorites') : t('profile.addToFavorites')}
    </Button>
  );
}

function Contacts({ p }: { p: PublicProfile }) {
  const t = useT();
  return (
    <Stack gap="2">
      {p.contacts.length === 0 && <Text color="fg.muted">{t('profile.noPublicContact')}</Text>}
      {p.contacts.map((c) => {
        const href = contactHref(c.type, c.value);
        return (
          <HStack key={`${c.type}-${c.value}`} justify="space-between">
            <Text fontSize="sm" color="fg.muted">{contactLabels[c.type] ?? c.type}</Text>
            {href ? (
              <Link href={href} rel="noopener noreferrer nofollow" target={href.startsWith('https') ? '_blank' : undefined}>{c.value}</Link>
            ) : (
              <Text>{c.value}</Text>
            )}
          </HStack>
        );
      })}
    </Stack>
  );
}

function Location({ p, muted = false }: { p: PublicProfile; muted?: boolean }) {
  const city = p.location ? `${p.location.commune} (${p.location.postal_code})` : null;
  const departement = p.establishment.city?.name;
  if (!city && !departement) return null;
  return (
    <Stack gap="0.5" fontSize={muted ? 'sm' : undefined} color={muted ? 'fg.muted' : undefined}>
      <Text>{[city, departement].filter(Boolean).join(' · ')}</Text>
      {p.location?.address && <Text>{p.location.address}</Text>}
    </Stack>
  );
}

/** `preview`: the professional's own preview, where adding herself to favorites makes no sense. */
export function ProfileInner({ profile: p, preview = false }: { profile: PublicProfile; preview?: boolean }) {
  const t = useT();
  const [active, setActive] = useState(0);
  const photos = p.photos;
  const current = photos[active];
  return (
    <Stack gap="6">
      <Grid templateColumns={{ base: '1fr', md: '3fr 2fr' }} gap="6">
        <Box>
          <Box borderRadius="lg" overflow="hidden" bg="bg.subtle" aspectRatio={3 / 4} maxH="75vh" mx="auto">
            {current ? (
              <Image src={current.url} alt={t('profile.photoAlt', { name: p.display_name, index: active + 1, total: photos.length })} width="100%" height="100%" objectFit="cover" />
            ) : (
              <Text p="8" color="fg.muted">{t('profile.noPhoto')}</Text>
            )}
          </Box>
          {photos.length > 1 && (
            <HStack mt="3" gap="2" wrap="wrap" role="group" aria-label={t('profile.galleryAriaLabel')}>
              {photos.map((ph, i) => (
                <Box
                  as="button"
                  key={ph.id}
                  onClick={() => setActive(i)}
                  aria-label={t('profile.showPhotoAriaLabel', { index: i + 1 })}
                  aria-pressed={i === active}
                  w="16"
                  h="20"
                  borderRadius="md"
                  overflow="hidden"
                  borderWidth="2px"
                  borderColor={i === active ? 'brand.solid' : 'transparent'}
                  opacity={i === active ? 1 : 0.65}
                  transition="opacity 150ms, border-color 150ms"
                  _hover={{ opacity: 1 }}
                  cursor="pointer"
                  p="0"
                  bg="bg.muted"
                >
                  <Image src={ph.url} alt="" width="100%" height="100%" objectFit="cover" loading="lazy" />
                </Box>
              ))}
            </HStack>
          )}
        </Box>
        <Stack gap="4">
          <Heading size="4xl" fontWeight="500">{p.display_name}</Heading>
          {p.headline && <Text fontSize="lg">{p.headline}</Text>}
          {!preview && <FavoriteButton p={p} />}
          {p.categories.length > 0 && (
            <Section title={t('profile.sectionServices')}>
              <HStack wrap="wrap" gap="2">
                {p.categories.map((c) => <Badge key={c.slug} variant="subtle">{c.name}</Badge>)}
              </HStack>
            </Section>
          )}
          <Section title={t('profile.sectionRates')}>
            {p.rates.length === 0 ? <Text color="fg.muted">{t('profile.ratesNotProvided')}</Text> : (
              <List.Root gap="2" listStyle="none">
                {p.rates.map((r) => (
                  <List.Item key={`${r.label}-${r.amount_cents}`} display="flex" justifyContent="space-between">
                    <span>{r.label}{r.duration_minutes ? ` · ${r.duration_minutes} min` : ''}</span>
                    <strong><Roses cents={r.amount_cents} /></strong>
                  </List.Item>
                ))}
              </List.Root>
            )}
          </Section>
          <Section title={t('profile.sectionContacts')}><Contacts p={p} /></Section>
          {p.establishment.independent ? (
            (p.location || p.establishment.city) && (
              <Section title={t('profile.sectionLocation')}><Location p={p} /></Section>
            )
          ) : (
            <Section title={t('profile.sectionEstablishment')}>
              <Stack gap="1">
                <Link href={`/etablissements/${p.establishment.slug}`} fontWeight="semibold">{p.establishment.display_name}</Link>
                <Location p={p} muted />
              </Stack>
            </Section>
          )}
        </Stack>
      </Grid>
      {p.description && (
        <Section title={t('profile.sectionPresentation')}><Text whiteSpace="pre-line">{p.description}</Text></Section>
      )}
      <Section title={t('profile.sectionDetails')}><Details p={p} /></Section>
    </Stack>
  );
}

// The catalogue is public (ADR-023); a staff session, when present, is still
// sent so a house sees its own restricted contacts.
function ProfileLoader({ slug }: { slug: string }) {
  const q = useQuery({
    queryKey: ['catalog', 'profile', slug],
    queryFn: ({ signal }) => api<PublicProfile>(`/profiles/${encodeURIComponent(slug)}`, { signal }),
  });
  return (
    <QueryBlock isPending={q.isPending} isError={q.isError} error={q.error} onRetry={() => q.refetch()}>
      {q.data && <ProfileInner profile={q.data} />}
    </QueryBlock>
  );
}

export default function ProfileView({ slug }: { slug: string }) {
  return (
    <Providers>
      <ProfileLoader slug={slug} />
    </Providers>
  );
}
