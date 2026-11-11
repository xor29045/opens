import { useQuery } from '@tanstack/react-query';
import { Badge, List, Stack, Text } from '@chakra-ui/react';
import Providers from '../../components/Providers';
import { Section, StatusBadge } from '../../components/ui';
import { QueryBlock } from '../dashboard/shared';
import { api } from '../../lib/api/client';
import { dateFr, reasonLabel } from '../../lib/format';
import { useT } from '../../i18n/useT';
import { ProfileInner } from '../catalog/ProfileView';
import type { components } from '../../lib/api/schema';

type PublicationStatus = components['schemas']['PublicationStatus'];
type PublicProfile = components['schemas']['PublicProfile'];

// The professional sees whether the profile is published and why, never
// amounts or invoices (§2.4).
function StatusInner({ independent }: { independent: boolean }) {
  const t = useT();
  const q = useQuery({ queryKey: ['pro', 'status'], queryFn: ({ signal }) => api<PublicationStatus>('/professional/me/publication-status', { signal }) });
  return (
    <QueryBlock isPending={q.isPending} isError={q.isError} error={q.error} onRetry={() => q.refetch()}>
      {q.data && (
        <Section title={t('pro.statusSectionTitle')} action={<StatusBadge value={q.data.status} />}>
          <Stack gap="3">
            {q.data.published ? (
              <Badge colorPalette="green" alignSelf="flex-start">{t('pro.publishedSince', { date: dateFr(q.data.published_at) })}</Badge>
            ) : (
              <>
                <Text>{t('pro.notYetVisible')}</Text>
                <List.Root ps="5">
                  {q.data.reasons.map((r) => <List.Item key={r}>{reasonLabel(r, independent)}</List.Item>)}
                </List.Root>
              </>
            )}
            <Text fontSize="sm" color="fg.muted">
              {independent ? t('pro.independentActivationNote') : t('pro.employedActivationNote')}
            </Text>
          </Stack>
        </Section>
      )}
    </QueryBlock>
  );
}

function PreviewInner() {
  const t = useT();
  const q = useQuery({ queryKey: ['pro', 'preview'], queryFn: ({ signal }) => api<PublicProfile>('/professional/me/preview', { signal }) });
  return (
    <QueryBlock isPending={q.isPending} isError={q.isError} error={q.error} onRetry={() => q.refetch()}>
      {q.data && (
        <Stack gap="4">
          <Text fontSize="sm" color="fg.muted">{t('pro.previewNote')}</Text>
          <ProfileInner profile={q.data} preview />
        </Stack>
      )}
    </QueryBlock>
  );
}

export function ProStatus({ independent = false }: { independent?: boolean }) {
  return <Providers><StatusInner independent={independent} /></Providers>;
}
export function ProPreview() {
  return <Providers><PreviewInner /></Providers>;
}
