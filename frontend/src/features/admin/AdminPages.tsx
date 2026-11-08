import { useState, type ReactNode } from 'react';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { Badge, Button, Field, Grid, HStack, Input, NativeSelect, Stack, Stat, Text, Code } from '@chakra-ui/react';
import Providers from '../../components/Providers';
import Pagination from '../../components/Pagination';
import { Section, StatusBadge } from '../../components/ui';
import { QueryBlock, DataTable, ActionDialog, type Column } from '../dashboard/shared';
import { api } from '../../lib/api/client';
import { describeError } from '../../lib/api/problem';
import { dateFr, dateTimeFr, eur, reasonLabels } from '../../lib/format';
import { useT } from '../../i18n/useT';
import type { components } from '../../lib/api/schema';

type S = components['schemas'];
type PageOf<T> = { items: T[]; page: number; page_size: number; total: number; total_pages: number };

function useList<T>(key: string, path: string, params: Record<string, string>, page: number) {
  const qs = new URLSearchParams({ page: String(page), page_size: '25' });
  for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
  return useQuery({
    queryKey: ['admin', key, qs.toString()],
    queryFn: ({ signal }) => api<PageOf<T>>(`${path}?${qs}`, { signal }),
    placeholderData: keepPreviousData,
  });
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <Field.Root w="52">
      <Field.Label>{label}</Field.Label>
      <NativeSelect.Root><NativeSelect.Field value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </NativeSelect.Field></NativeSelect.Root>
    </Field.Root>
  );
}

function Wrap({ children }: { children: ReactNode }) {
  return <Providers>{children}</Providers>;
}

// ---------------------------------------------------------------- KPIs

function DashboardInner() {
  const t = useT();
  const q = useQuery({ queryKey: ['admin', 'stats'], queryFn: ({ signal }) => api<S['AdminStats']>('/admin/stats', { signal }) });
  return (
    <QueryBlock isPending={q.isPending} isError={q.isError} error={q.error} onRetry={() => q.refetch()}>
      {q.data && (
        <Stack gap="6">
          <Grid templateColumns={{ base: '1fr 1fr', md: 'repeat(3, 1fr)' }} gap="4">
            {[
              [t('admin.dashboard.publishedProfiles'), q.data.published_profiles, '/admin/profils'],
              [t('admin.dashboard.mrr'), eur(q.data.mrr_cents), '/admin/abonnements'],
            ].map(([label, value, href]) => (
              <Stat.Root key={String(label)} borderWidth="1px" borderColor="border" borderRadius="lg" p="4">
                <Stat.Label><a href={String(href)}>{label}</a></Stat.Label>
                <Stat.ValueText>{value}</Stat.ValueText>
              </Stat.Root>
            ))}
          </Grid>
          <Section title={t('admin.dashboard.subscriptionsByStatus')}>
            {Object.entries(q.data.subscriptions_by_status ?? {}).map(([k, v]) => (
              <HStack key={k} justify="space-between"><StatusBadge value={k} /><Text>{v}</Text></HStack>
            ))}
          </Section>
          <Section title={t('admin.dashboard.upcomingDue')}>
            <Text fontSize="sm" color="fg.muted" mb="3">{t('admin.dashboard.upcomingDueNote')}</Text>
            <DataTable
              rows={(q.data.upcoming_due ?? []).map((d) => ({ ...d, id: d.subscription_id }))}
              empty={t('admin.dashboard.emptyUpcoming')} caption={t('admin.dashboard.upcomingCaption')}
              columns={[
                { key: 'name', header: t('admin.dashboard.colEstablishment'), cell: (d) => d.establishment_name },
                { key: 'status', header: t('admin.dashboard.colStatus'), cell: (d) => <StatusBadge value={d.status} /> },
                { key: 'end', header: t('admin.dashboard.colDue'), cell: (d) => dateFr(d.current_period_end) },
              ]}
            />
          </Section>
        </Stack>
      )}
    </QueryBlock>
  );
}

// ---------------------------------------------------------------- establishments

// Manual activation of the subscription, without payment.
function SubscriptionActivator({ id, active, onDone }: { id: string; active: boolean; onDone: () => void }) {
  const t = useT();
  const [days, setDays] = useState('30');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const n = Number(days);
  const valid = Number.isInteger(n) && n >= 1 && n <= 730;
  const activate = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const sub = await api<S['Subscription']>(`/admin/establishments/${id}/subscription/activate`, { method: 'POST', body: { days: n } });
      setMessage(t('admin.subscriptionActivator.activatedMessage', { date: dateFr(sub.current_period_end) }));
      onDone();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title={t('admin.subscriptionActivator.sectionTitle')}>
      <Text fontSize="sm" color="fg.muted" mb="3">
        {t('admin.subscriptionActivator.noteBase')}{active ? t('admin.subscriptionActivator.noteExtendSuffix') : ''}.
      </Text>
      <HStack align="flex-end" gap="2" wrap="wrap">
        <Field.Root w="40" invalid={!valid}>
          <Field.Label>{t('admin.subscriptionActivator.durationLabel')}</Field.Label>
          <Input type="number" inputMode="numeric" min={1} max={730} value={days} onChange={(e) => setDays(e.target.value)} />
        </Field.Root>
        <Button colorPalette="brand" loading={busy} disabled={!valid || busy} onClick={activate}>
          {active ? t('admin.subscriptionActivator.extendButton') : t('admin.subscriptionActivator.activateButton')}
        </Button>
      </HStack>
      {message && <Text mt="2" color="success" role="status">{message}</Text>}
      {error && <Text mt="2" color="danger" role="alert">{error}</Text>}
    </Section>
  );
}

function EstablishmentDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'establishment', id], queryFn: ({ signal }) => api<{
    establishment: S['Establishment']; manager: S['User']; profiles: S['AdminProfile'][]; subscription: S['Subscription'] | null;
    blocking_reasons: string[];
  }>(`/admin/establishments/${id}`, { signal }) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] });
  const post = (path: string, body: unknown) => api(`/admin/establishments/${id}${path}`, { method: 'POST', body }).then(refresh);
  return (
    <QueryBlock isPending={q.isPending} isError={q.isError} error={q.error} onRetry={() => q.refetch()}>
      {q.data && (() => {
        const e = q.data.establishment;
        const verif = e.contacts.find((c) => c.is_verification_phone);
        return (
          <Stack gap="6">
            <Button alignSelf="flex-start" size="sm" variant="ghost" onClick={onBack}>{t('admin.establishmentDetail.back')}</Button>
            <Section title={e.display_name || t('admin.common.noName')} action={e.is_hidden ? <Badge colorPalette="red">{t('admin.establishmentDetail.hiddenBadge')}</Badge> : undefined}>
              <Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap="2" fontSize="sm">
                <Text>{t('admin.establishmentDetail.legalName', { value: e.legal_name || t('admin.common.dash') })}</Text>
                <Text>{t('admin.establishmentDetail.manager', { username: q.data.manager.username, status: q.data.manager.status })}</Text>
                <Text>{t('admin.establishmentDetail.city', { value: e.city?.name ?? t('admin.common.dash') })}</Text>
                <Text>{t('admin.establishmentDetail.verificationPhone')}{verif ? <Code>{verif.value}</Code> : t('admin.common.dash')}</Text>
                <Text>{t('admin.establishmentDetail.createdAt', { date: dateFr(e.created_at) })}</Text>
                <Text>
                  {q.data.subscription ? <>{t('admin.establishmentDetail.subscriptionWithStatus')}<StatusBadge value={q.data.subscription.status} /></> : t('admin.establishmentDetail.subscriptionNone')}
                  {q.data.subscription?.current_period_end ? t('admin.establishmentDetail.subscriptionUntil', { date: dateFr(q.data.subscription.current_period_end) }) : ''}
                </Text>
              </Grid>
              {q.data.blocking_reasons.length > 0 && (
                <Text mt="2" fontSize="sm" color="fg.muted">{t('admin.establishmentDetail.blockingReasons', { list: q.data.blocking_reasons.map((r) => reasonLabels[r] ?? r).join(' · ') })}</Text>
              )}
              <HStack mt="4" gap="2" wrap="wrap">
                {e.is_hidden ? (
                  <ActionDialog trigger={t('admin.establishmentDetail.unhideTrigger')} title={t('admin.establishmentDetail.unhideTitle')} confirmLabel={t('admin.establishmentDetail.unhideTrigger')}
                    description={t('admin.establishmentDetail.unhideDescription')} onConfirm={() => post('/unhide', {})} />
                ) : (
                  <ActionDialog trigger={t('admin.establishmentDetail.hideTrigger')} title={t('admin.establishmentDetail.hideTitle')} withReason danger confirmLabel={t('admin.establishmentDetail.hideTrigger')}
                    description={t('admin.establishmentDetail.hideDescription')} onConfirm={(reason) => post('/hide', { reason })} />
                )}
              </HStack>
            </Section>
            <SubscriptionActivator id={id} active={q.data.subscription?.status === 'ACTIVE'} onDone={refresh} />
            <Section title={t('admin.establishmentDetail.profilesSectionTitle', { count: q.data.profiles.length })}>
              <DataTable rows={q.data.profiles} empty={t('admin.establishmentDetail.emptyProfiles')} caption={t('admin.establishmentDetail.profilesCaption')} columns={[
                { key: 'name', header: t('admin.establishmentDetail.colName'), cell: (p) => p.display_name },
                { key: 'status', header: t('admin.establishmentDetail.colStatus'), cell: (p) => <StatusBadge value={p.status} /> },
                { key: 'pub', header: t('admin.establishmentDetail.colPublished'), cell: (p) => (p.is_published ? t('admin.common.yes') : t('admin.common.no')) },
              ]} />
            </Section>
          </Stack>
        );
      })()}
    </QueryBlock>
  );
}

function EstablishmentsInner() {
  const t = useT();
  const [sub, setSub] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const q = useList<S['AdminEstablishmentRow']>('establishments', '/admin/establishments', { subscription_status: sub, q: query }, page);
  if (selected) return <EstablishmentDetail id={selected} onBack={() => setSelected(null)} />;
  const columns: Column<S['AdminEstablishmentRow']>[] = [
    { key: 'name', header: t('admin.establishments.colEstablishment'), cell: (e) => <Button variant="plain" size="sm" p="0" onClick={() => setSelected(e.id)}>{e.display_name || t('admin.common.noName')}</Button> },
    { key: 'legal', header: t('admin.establishments.colLegalName'), cell: (e) => e.legal_name || t('admin.common.dash') },
    { key: 'manager', header: t('admin.establishments.colManager'), cell: (e) => `${e.manager_username} (${e.manager_status === 'ACTIVE' ? t('admin.establishments.managerActive') : t('admin.establishments.managerSuspended')})` },
    { key: 'sub', header: t('admin.establishments.colSubscription'), cell: (e) => (e.subscription_status ? <StatusBadge value={e.subscription_status} /> : t('admin.common.dash')) },
    { key: 'profiles', header: t('admin.establishments.colProfiles'), cell: (e) => `${e.published_count}/${e.profiles_count}` },
    { key: 'hidden', header: '', cell: (e) => (e.is_hidden ? <Badge colorPalette="red">{t('admin.establishmentDetail.hiddenBadge')}</Badge> : null) },
  ];
  return (
    <Section title={t('admin.establishments.sectionTitle')}>
      <HStack gap="4" mb="4" wrap="wrap" align="flex-end">
        <Select label={t('admin.establishments.subscriptionFilterLabel')} value={sub} onChange={(v) => { setSub(v); setPage(1); }}
          options={[['', t('admin.common.all')], ['ACTIVE', t('admin.establishments.filterActive')], ['PAST_DUE', t('admin.establishments.filterPastDue')], ['INCOMPLETE', t('admin.establishments.filterIncomplete')], ['CANCELED', t('admin.establishments.filterCanceled')], ['NONE', t('admin.establishments.filterNone')]]} />
        <Field.Root w="64"><Field.Label>{t('admin.establishments.searchLabel')}</Field.Label><Input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder={t('admin.establishments.searchPlaceholder')} /></Field.Root>
      </HStack>
      <QueryBlock isPending={q.isPending} isError={q.isError} error={q.error} onRetry={() => q.refetch()}>
        {q.data && <><DataTable columns={columns} rows={q.data.items} empty={t('admin.establishments.emptyEstablishments')} caption={t('admin.establishments.caption')} />
          <Pagination page={q.data.page} totalPages={q.data.total_pages} onPage={setPage} /></>}
      </QueryBlock>
    </Section>
  );
}

// ---------------------------------------------------------------- profiles

function ProfilesInner() {
  const t = useT();
  const qc = useQueryClient();
  const [published, setPublished] = useState('');
  const [hidden, setHidden] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const q = useList<S['AdminProfile']>('profiles', '/admin/profiles', { published, hidden, q: query }, page);
  const post = (id: string, path: string, body: unknown) => api(`/admin/profiles/${id}${path}`, { method: 'POST', body }).then(() => qc.invalidateQueries({ queryKey: ['admin'] }));
  const columns: Column<S['AdminProfile']>[] = [
    { key: 'name', header: t('admin.profiles.colName'), cell: (p) => p.display_name },
    { key: 'status', header: t('admin.profiles.colStatus'), cell: (p) => <StatusBadge value={p.status} /> },
    { key: 'pub', header: t('admin.profiles.colPublished'), cell: (p) => (p.is_published ? <a href={`/profils/${p.slug}`} target="_blank" rel="noopener noreferrer">{t('admin.profiles.viewLink')}</a> : t('admin.common.no')) },
    { key: 'act', header: '', cell: (p) => (p.is_hidden ? (
      <ActionDialog trigger={t('admin.profiles.unhideTrigger')} title={t('admin.profiles.unhideTitle')} confirmLabel={t('admin.profiles.unhideTrigger')} description={t('admin.profiles.unhideDescriptionWithReason', { reason: p.hidden_reason ?? t('admin.common.dash') })} onConfirm={() => post(p.id, '/unhide', {})} />
    ) : (
      <ActionDialog trigger={t('admin.profiles.hideTrigger')} title={t('admin.profiles.hideTitle')} withReason danger confirmLabel={t('admin.profiles.hideTrigger')} description={t('admin.profiles.hideDescription')} onConfirm={(reason) => post(p.id, '/hide', { reason })} />
    )) },
  ];
  return (
    <Section title={t('admin.profiles.sectionTitle')}>
      <HStack gap="4" mb="4" wrap="wrap" align="flex-end">
        <Select label={t('admin.profiles.publicationLabel')} value={published} onChange={(v) => { setPublished(v); setPage(1); }} options={[['', t('admin.common.all')], ['true', t('admin.profiles.publishedFilter')], ['false', t('admin.profiles.unpublishedFilter')]]} />
        <Select label={t('admin.profiles.hiddenLabel')} value={hidden} onChange={(v) => { setHidden(v); setPage(1); }} options={[['', t('admin.common.all')], ['true', t('admin.profiles.hiddenFilter')], ['false', t('admin.profiles.visibleFilter')]]} />
        <Field.Root w="64"><Field.Label>{t('admin.profiles.nameLabel')}</Field.Label><Input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} /></Field.Root>
      </HStack>
      <QueryBlock isPending={q.isPending} isError={q.isError} error={q.error} onRetry={() => q.refetch()}>
        {q.data && <><DataTable columns={columns} rows={q.data.items} empty={t('admin.profiles.emptyProfiles')} caption={t('admin.profiles.caption')} />
          <Pagination page={q.data.page} totalPages={q.data.total_pages} onPage={setPage} /></>}
      </QueryBlock>
    </Section>
  );
}

// ---------------------------------------------------------------- users

function UsersInner() {
  const t = useT();
  const qc = useQueryClient();
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [temp, setTemp] = useState<{ user: string; password: string } | null>(null);
  const q = useList<S['AdminUser']>('users', '/admin/users', { role, status, q: query }, page);
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] });
  const columns: Column<S['AdminUser']>[] = [
    { key: 'name', header: t('admin.users.colName'), cell: (u) => u.username },
    { key: 'role', header: t('admin.users.colRole'), cell: (u) => u.role },
    { key: 'status', header: t('admin.users.colStatus'), cell: (u) => <StatusBadge value={u.status} /> },
    { key: 'login', header: t('admin.users.colLastLogin'), cell: (u) => dateTimeFr(u.last_login_at) },
    { key: 'act', header: '', cell: (u) => (u.role === 'ADMIN' ? null : (
      <HStack gap="1" wrap="wrap">
        {u.status === 'ACTIVE' && (
          <ActionDialog trigger={t('admin.users.suspendTrigger')} title={t('admin.users.suspendTitle', { username: u.username })} withReason danger confirmLabel={t('admin.users.suspendTrigger')}
            description={u.role === 'MANAGER' ? t('admin.users.suspendDescriptionManager') : t('admin.users.suspendDescriptionOther')}
            onConfirm={(reason) => api(`/admin/users/${u.id}/suspend`, { method: 'POST', body: { reason } }).then(refresh)} />
        )}
        {u.status === 'SUSPENDED' && (
          <ActionDialog trigger={t('admin.users.restoreTrigger')} title={t('admin.users.restoreTitle', { username: u.username })} confirmLabel={t('admin.users.restoreTrigger')} description={t('admin.users.restoreDescription')}
            onConfirm={() => api(`/admin/users/${u.id}/restore`, { method: 'POST', body: {} }).then(refresh)} />
        )}
        {u.role === 'MANAGER' && u.status === 'ACTIVE' && (
          <ActionDialog trigger={t('admin.users.resetPasswordTrigger')} title={t('admin.users.resetPasswordTitle')} withReason confirmLabel={t('admin.users.resetPasswordConfirm')}
            description={t('admin.users.resetPasswordDescription')}
            onConfirm={async (reason) => {
              const r = await api<{ temporary_password: string }>(`/admin/users/${u.id}/password-reset`, { method: 'POST', body: { reason } });
              setTemp({ user: u.username, password: r.temporary_password });
            }} />
        )}
        {u.status !== 'DELETED' && (
          <ActionDialog trigger={t('admin.users.deleteTrigger')} title={t('admin.users.deleteTitle', { username: u.username })} withReason danger confirmLabel={t('admin.users.deleteTrigger')}
            description={u.role === 'MANAGER' ? t('admin.users.deleteDescriptionManager') : t('admin.users.deleteDescriptionOther')}
            onConfirm={(reason) => api(`/admin/users/${u.id}`, { method: 'DELETE', body: { reason } }).then(refresh)} />
        )}
      </HStack>
    )) },
  ];
  return (
    <Section title={t('admin.users.sectionTitle')}>
      {temp && (
        <Stack mb="4" p="3" borderWidth="1px" borderColor="warning" borderRadius="md" role="status">
          <Text>{t('admin.users.tempPasswordNotice', { user: temp.user })}</Text>
          <Code p="2" userSelect="all">{temp.password}</Code>
          <Button size="xs" alignSelf="flex-start" onClick={() => setTemp(null)}>{t('admin.users.hideTempPassword')}</Button>
        </Stack>
      )}
      <HStack gap="4" mb="4" wrap="wrap" align="flex-end">
        <Select label={t('admin.users.roleFilterLabel')} value={role} onChange={(v) => { setRole(v); setPage(1); }} options={[['', t('admin.common.all')], ['MANAGER', t('admin.users.roleManagers')], ['PROFESSIONAL', t('admin.users.roleProfessionals')], ['ADMIN', t('admin.users.roleAdmins')]]} />
        <Select label={t('admin.users.statusFilterLabel')} value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[['', t('admin.users.statusActiveAndSuspended')], ['ACTIVE', t('admin.users.statusActive')], ['SUSPENDED', t('admin.users.statusSuspended')], ['DELETED', t('admin.users.statusDeleted')]]} />
        <Field.Root w="64"><Field.Label>{t('admin.users.usernameLabel')}</Field.Label><Input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} /></Field.Root>
      </HStack>
      <QueryBlock isPending={q.isPending} isError={q.isError} error={q.error} onRetry={() => q.refetch()}>
        {q.data && <><DataTable columns={columns} rows={q.data.items} empty={t('admin.users.emptyUsers')} caption={t('admin.users.caption')} />
          <Pagination page={q.data.page} totalPages={q.data.total_pages} onPage={setPage} /></>}
      </QueryBlock>
    </Section>
  );
}

// ---------------------------------------------------------------- billing

function BillingInner() {
  const t = useT();
  const qc = useQueryClient();
  const [subStatus, setSubStatus] = useState('');
  const [payStatus, setPayStatus] = useState('');
  const [subPage, setSubPage] = useState(1);
  const [payPage, setPayPage] = useState(1);
  const subs = useList<S['AdminSubscription']>('subscriptions', '/admin/subscriptions', { status: subStatus }, subPage);
  const pays = useList<S['AdminPayment']>('payments', '/admin/payments', { status: payStatus }, payPage);
  return (
    <Stack gap="6">
      <Section title={t('admin.billing.subscriptionsSectionTitle')}>
        <HStack mb="4"><Select label={t('admin.billing.subStatusFilterLabel')} value={subStatus} onChange={(v) => { setSubStatus(v); setSubPage(1); }}
          options={[['', t('admin.common.all')], ['ACTIVE', t('admin.billing.subStatusActive')], ['PAST_DUE', t('admin.billing.subStatusPastDue')], ['INCOMPLETE', t('admin.billing.subStatusIncomplete')], ['CANCELED', t('admin.billing.subStatusCanceled')], ['TRIALING', t('admin.billing.subStatusTrialing')]]} /></HStack>
        <QueryBlock isPending={subs.isPending} isError={subs.isError} error={subs.error} onRetry={() => subs.refetch()}>
          {subs.data && <><DataTable rows={subs.data.items} empty={t('admin.billing.emptySubscriptions')} caption={t('admin.billing.subscriptionsCaption')} columns={[
            { key: 'est', header: t('admin.billing.colEstablishment'), cell: (s) => s.establishment_name },
            { key: 'plan', header: t('admin.billing.colPlan'), cell: (s) => s.plan_code },
            { key: 'status', header: t('admin.billing.colStatus'), cell: (s) => <StatusBadge value={s.status} /> },
            { key: 'end', header: t('admin.billing.colPeriodEnd'), cell: (s) => dateFr(s.current_period_end) },
            { key: 'cancel', header: '', cell: (s) => (s.cancel_at_period_end ? <Badge>{t('admin.billing.scheduledCancelBadge')}</Badge> : null) },
          ]} /><Pagination page={subs.data.page} totalPages={subs.data.total_pages} onPage={setSubPage} /></>}
        </QueryBlock>
      </Section>
      <Section title={t('admin.billing.paymentsSectionTitle')}>
        <HStack mb="4"><Select label={t('admin.billing.payStatusFilterLabel')} value={payStatus} onChange={(v) => { setPayStatus(v); setPayPage(1); }}
          options={[['', t('admin.common.all')], ['PENDING', t('admin.billing.payStatusPending')], ['CONFIRMING', t('admin.billing.payStatusConfirming')], ['PARTIAL', t('admin.billing.payStatusPartial')], ['PAID', t('admin.billing.payStatusPaid')], ['EXPIRED', t('admin.billing.payStatusExpired')], ['FAILED', t('admin.billing.payStatusFailed')], ['REFUNDED', t('admin.billing.payStatusRefunded')]]} /></HStack>
        <QueryBlock isPending={pays.isPending} isError={pays.isError} error={pays.error} onRetry={() => pays.refetch()}>
          {pays.data && <><DataTable rows={pays.data.items} empty={t('admin.billing.emptyPayments')} caption={t('admin.billing.paymentsCaption')} columns={[
            { key: 'date', header: t('admin.billing.colCreatedAt'), cell: (p) => dateFr(p.created_at) },
            { key: 'amount', header: t('admin.billing.colAmount'), cell: (p) => eur(p.amount_cents) },
            { key: 'crypto', header: t('admin.billing.colReceivedExpected'), cell: (p) => `${p.pay_amount_received ?? '—'} / ${p.pay_amount_expected ?? '—'} ${p.pay_currency ?? ''}` },
            { key: 'status', header: t('admin.billing.colStatusPay'), cell: (p) => <StatusBadge value={p.status} /> },
            { key: 'provider', header: t('admin.billing.colProvider'), cell: (p) => <Text fontSize="xs">{p.provider} {p.provider_payment_id ?? ''}</Text> },
            { key: 'act', header: '', cell: (p) => (
              <ActionDialog trigger={t('admin.billing.reconcileTrigger')} title={t('admin.billing.reconcileTitle')} withReason confirmLabel={p.status === 'PARTIAL' ? t('admin.billing.reconcileConfirmAccept') : t('admin.billing.reconcileConfirmRecheck')}
                description={p.status === 'PARTIAL' ? t('admin.billing.reconcileDescriptionPartial') : t('admin.billing.reconcileDescriptionOther')}
                onConfirm={(reason) => api(`/admin/payments/${p.id}/reconcile`, { method: 'POST', body: { reason, force_paid: p.status === 'PARTIAL' } })
                  .then(() => qc.invalidateQueries({ queryKey: ['admin'] }))} />
            ) },
          ]} /><Pagination page={pays.data.page} totalPages={pays.data.total_pages} onPage={setPayPage} /></>}
        </QueryBlock>
      </Section>
    </Stack>
  );
}

export const AdminDashboard = () => <Wrap><DashboardInner /></Wrap>;
export const AdminEstablishments = () => <Wrap><EstablishmentsInner /></Wrap>;
export const AdminProfiles = () => <Wrap><ProfilesInner /></Wrap>;
export const AdminUsers = () => <Wrap><UsersInner /></Wrap>;
export const AdminBilling = () => <Wrap><BillingInner /></Wrap>;
