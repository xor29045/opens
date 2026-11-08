import { useState } from 'react';
import { Button, Box, Grid, HStack, Image, Stack, Text, Badge } from '@chakra-ui/react';
import { Section } from '../../components/ui';
import { api } from '../../lib/api/client';
import { describeError } from '../../lib/api/problem';
import { useT } from '../../i18n/useT';
import type { Photo } from './profileApi';

const MAX_BYTES = 10 * 1024 * 1024;

/** Upload, primary photo, ordering and deletion (RM-26). The server re-encodes every image. */
export default function PhotoManager({ base, photos, onChange }: { base: string; photos: Photo[]; onChange: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ordered = [...photos].sort((a, b) => a.position - b.position);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onChange();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  const upload = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setError(t('photoManager.tooLarge'));
      return;
    }
    const form = new FormData();
    form.append('file', file);
    return act(() => api(`${base}/photos`, { method: 'POST', formData: form, timeoutMs: 60_000 }));
  };

  const move = (index: number, dir: -1 | 1) => {
    const next = [...ordered];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target]!, next[index]!];
    return act(() => api(`${base}/photos/order`, { method: 'PUT', body: { photo_ids: next.map((p) => p.id) } }));
  };

  return (
    <Section title={t('photoManager.sectionTitle', { count: photos.length })}>
      <Stack gap="4">
        <Text fontSize="sm" color="fg.muted">
          {t('photoManager.intro')}
        </Text>
        <Box>
          <label>
            <span style={{ display: 'inline-block', marginBottom: 8 }}>{t('photoManager.addPhoto')}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy || photos.length >= 12}
              onChange={(e) => upload(e.target.files?.[0])}
              aria-label={t('photoManager.addPhoto')}
            />
          </label>
        </Box>
        {photos.length > 0 && (
          <Grid templateColumns={{ base: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }} gap="3">
            {ordered.map((p, i) => (
              <Stack key={p.id} borderWidth="1px" borderColor="border" borderRadius="md" p="2" gap="2">
                <Box aspectRatio={3 / 4} bg="bg.subtle" borderRadius="sm" overflow="hidden">
                  <Image src={p.url} alt={t('photoManager.photoAlt', { index: i + 1 })} width="100%" height="100%" objectFit="cover" />
                </Box>
                <HStack justify="space-between">
                  {p.is_primary ? <Badge colorPalette="brand">{t('photoManager.primaryBadge')}</Badge> : (
                    <Button size="xs" variant="outline" disabled={busy} onClick={() => act(() => api(`${base}/photos/${p.id}`, { method: 'PATCH', body: { is_primary: true } }))}>
                      {t('photoManager.setPrimaryButton')}
                    </Button>
                  )}
                </HStack>
                <HStack justify="space-between">
                  <Button size="xs" variant="ghost" aria-label={t('photoManager.moveUpAriaLabel', { index: i + 1 })} disabled={busy || i === 0} onClick={() => move(i, -1)}>↑</Button>
                  <Button size="xs" variant="ghost" aria-label={t('photoManager.moveDownAriaLabel', { index: i + 1 })} disabled={busy || i === ordered.length - 1} onClick={() => move(i, 1)}>↓</Button>
                  <Button size="xs" variant="ghost" colorPalette="red" aria-label={t('photoManager.deleteAriaLabel', { index: i + 1 })} disabled={busy} onClick={() => act(() => api(`${base}/photos/${p.id}`, { method: 'DELETE' }))}>{t('photoManager.deleteButton')}</Button>
                </HStack>
              </Stack>
            ))}
          </Grid>
        )}
        {error && <Text color="danger" role="alert">{error}</Text>}
      </Stack>
    </Section>
  );
}
