import { useQuery } from '@tanstack/react-query';
import { Badge, Button, Grid, HStack, Stack, Text, Alert } from '@chakra-ui/react';
import Providers from '../../components/Providers';
import { Section, StatusBadge } from '../../components/ui';
import { QueryBlock, DataTable, type Column } from '../dashboard/shared';
import { api } from '../../lib/api/client';
import { reasonLabels, dateFr } from '../../lib/format';
import { useT } from '../../i18n/useT';
import type { components } from '../../lib/api/schema';

type Overview = components['schemas']['ManagerOverview'];
type ProfileSummary = components['schemas']['ProfileSummary'];

function Inner() {
  const q = useQuery({ queryKey: ['manager', 'overview'], queryFn: ({ signal }) => api<Overview>('/manager/publication-status', { signal }) });
  return (
    <QueryBlock isPending={q.isPending} isError={q.isError} error={q.error} onRetry={() => q.refetch()}>
      {q.data && <OverviewBody o={q.data} />}
    </QueryBlock>
  );
}

function OverviewBody({ o }: { o: Overview }) {
  const t = useT();
  const checklistLabels: Record<string, string> = {
    establishment_complete: t('manager.overview.checklistEstablishmentComplete'),
    subscription_active: t('manager.overview.checklistSubscriptionActive'),
  };
  const columns: Column<ProfileSummary>[] = [
    { key: 'name', header: t('manager.overview.colProfessional'), cell: (p) => <a href={`/gerant/dashboard/profils/${p.id}`}>{p.display_name}</a> },
    { key: 'status', header: t('manager.overview.colStatus'), cell: (p) => <StatusBadge value={p.status} /> },
    { key: 'pub', header: t('manager.overview.colPublication'), cell: (p) => (p.publication.published ? <Badge colorPalette="green">{t('manager.common.published')}</Badge> : (
      <Text fontSize="sm" color="fg.muted">{p.publication.reasons.map((r) => reasonLabels[r] ?? r).join(' · ') || '—'}</Text>
    )) },
    { key: 'edit', header: t('manager.overview.colLastEdit'), cell: (p) => <Text fontSize="sm">{dateFr(p.last_edit.at)}{p.last_edit.by ? ` · ${p.last_edit.by}` : ''}</Text> },
  ];
  return (
    <Stack gap="6">
      {!o.entitled && o.subscription?.status !== 'PAST_DUE' && (
        <Alert.Root status="info"><Alert.Content>
          <Alert.Title>{t('manager.overview.noSubscriptionTitle')}</Alert.Title>
          <Alert.Description>
            {t('manager.overview.noSubscriptionBodyPrefix')} <a href="/gerant/dashboard/abonnement">{t('manager.overview.subscribeLink')}</a>
          </Alert.Description>
        </Alert.Content></Alert.Root>
      )}
      {o.subscription?.status === 'PAST_DUE' && (
        <Alert.Root status="warning"><Alert.Content>
          <Alert.Title>{t('manager.overview.pastDueTitle')}</Alert.Title>
          <Alert.Description>{t('manager.overview.pastDueBodyPrefix')} <a href="/gerant/dashboard/abonnement">{t('manager.overview.regularizeLink')}</a>.</Alert.Description>
        </Alert.Content></Alert.Root>
      )}
      <Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap="6">
        <Section title={t('manager.overview.checklistSectionTitle')}>
          <Stack gap="2">
            {o.checklist.map((c) => (
              <HStack key={c.key} justify="space-between">
                <Text fontSize="sm">{checklistLabels[c.key] ?? c.key}</Text>
                <Badge colorPalette={c.done ? 'green' : 'gray'}>{c.done ? t('manager.overview.checklistOk') : t('manager.overview.checklistTodo')}</Badge>
              </HStack>
            ))}
          </Stack>
          {o.blocking_reasons.length > 0 && (
            <Text mt="3" fontSize="sm" color="fg.muted">{t('manager.overview.blockingReasonsPrefix')}{o.blocking_reasons.map((r) => reasonLabels[r] ?? r).join(' · ')}</Text>
          )}
          <HStack mt="4">
            <Button asChild size="sm" variant="outline"><a href="/gerant/dashboard/etablissement">{t('manager.overview.editSheetButton')}</a></Button>
          </HStack>
        </Section>
      </Grid>
      <Section title={t('manager.overview.professionalsWithCount', { count: o.profiles.length })} action={<Button asChild size="xs" variant="outline"><a href="/gerant/dashboard/profils">{t('manager.overview.manageButton')}</a></Button>}>
        <DataTable columns={columns} rows={o.profiles} empty={t('manager.overview.emptyProfiles')} caption={t('manager.overview.profilesCaption')} />
      </Section>
    </Stack>
  );
}

export default function ManagerOverview() {
  return (
    <Providers>
      <Inner />
    </Providers>
  );
}
