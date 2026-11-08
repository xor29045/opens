import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Badge, Button, HStack, Stack, Text, Grid, NativeSelect } from '@chakra-ui/react';
import Providers from '../../components/Providers';
import Pagination from '../../components/Pagination';
import { Section, StatusBadge } from '../../components/ui';
import { QueryBlock, DataTable, ActionDialog, type Column } from '../dashboard/shared';
import { api, apiBlob } from '../../lib/api/client';
import { ApiError, describeError } from '../../lib/api/problem';
import { dateFr, eur } from '../../lib/format';
import { useT } from '../../i18n/useT';
import type { components } from '../../lib/api/schema';

type SubscriptionView = components['schemas']['SubscriptionView'];
type Plan = components['schemas']['Plan'];
type Payment = components['schemas']['Payment'];
type Invoice = components['schemas']['Invoice'];
type Stats = components['schemas']['EstablishmentStats'];
type PageOf<T> = { items: T[]; page: number; page_size: number; total: number; total_pages: number };

const billingBase = (independent: boolean) => (independent ? '/professional/me/billing' : '/billing');

/** Opens the hosted crypto invoice (NOWPayments). Only https URLs are followed. */
function goToInvoice(p: Payment) {
  if (p.invoice_url && p.invoice_url.startsWith('https://')) window.location.assign(p.invoice_url);
}

function Reminder({ v, independent }: { v: SubscriptionView; independent: boolean }) {
  const t = useT();
  const r = v.reminder;
  if (r.level === 'renewal_due') {
    return (
      <Alert.Root status="info"><Alert.Content>
        <Alert.Title>{t('manager.billing.renewalDueTitle')}</Alert.Title>
        <Alert.Description>{t('manager.billing.renewalDueBody', { date: dateFr(r.due_at), days: r.days_left })}</Alert.Description>
      </Alert.Content></Alert.Root>
    );
  }
  if (r.level === 'past_due') {
    return (
      <Alert.Root status="warning"><Alert.Content>
        <Alert.Title>{t('manager.billing.pastDueTitle')}</Alert.Title>
        <Alert.Description>{independent ? t('manager.billing.pastDueBodyIndependent', { date: dateFr(r.due_at) }) : t('manager.billing.pastDueBodyManager', { date: dateFr(r.due_at) })}</Alert.Description>
      </Alert.Content></Alert.Root>
    );
  }
  if (r.level === 'grace_over') {
    return (
      <Alert.Root status="error"><Alert.Content>
        <Alert.Title>{independent ? t('manager.billing.graceOverTitleIndependent') : t('manager.billing.graceOverTitleManager')}</Alert.Title>
        <Alert.Description>{independent ? t('manager.billing.graceOverBodyIndependent') : t('manager.billing.graceOverBodyManager')}</Alert.Description>
      </Alert.Content></Alert.Root>
    );
  }
  return null;
}

function SubscriptionInner({ independent }: { independent: boolean }) {
  const t = useT();
  const base = billingBase(independent);
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const sub = useQuery({ queryKey: ['billing', 'subscription'], queryFn: ({ signal }) => api<SubscriptionView>(`${base}/subscription`, { signal }) });
  const plans = useQuery({ queryKey: ['billing', 'plans', independent], queryFn: ({ signal }) => api<{ items: Plan[] }>(independent ? '/billing/plans?audience=independent' : '/billing/plans', { auth: false, signal }) });
  const payments = useQuery({ queryKey: ['billing', 'payments', page], queryFn: ({ signal }) => api<PageOf<Payment>>(`${base}/payments?page=${page}`, { signal }) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['billing'] });

  // Formule unique : on prend la première de la liste.
  const plan = plans.data?.items?.[0];

  const call = async (path: string, body?: unknown) => {
    setError(null);
    try {
      const p = await api<Payment>(path, { method: 'POST', body });
      refresh();
      return p;
    } catch (e) {
      setError(e instanceof ApiError && e.status === 502 ? t('manager.billing.paymentProviderDown') : describeError(e));
      throw e;
    }
  };

  const columns: Column<Payment>[] = [
    { key: 'date', header: t('manager.billing.colCreatedAt'), cell: (p) => dateFr(p.created_at) },
    { key: 'amount', header: t('manager.billing.colAmount'), cell: (p) => eur(p.amount_cents) },
    { key: 'period', header: t('manager.billing.colPeriod'), cell: (p) => (p.period_start ? `${dateFr(p.period_start)} → ${dateFr(p.period_end)}` : '—') },
    { key: 'crypto', header: t('manager.billing.colCrypto'), cell: (p) => (p.pay_amount_received ? `${p.pay_amount_received} ${p.pay_currency ?? ''}` : '—') },
    { key: 'status', header: t('manager.billing.colStatus'), cell: (p) => <StatusBadge value={p.status} /> },
    { key: 'pay', header: '', cell: (p) => ((p.status === 'PENDING' || p.status === 'CONFIRMING') && p.invoice_url ? <Button size="xs" onClick={() => goToInvoice(p)}>{t('manager.billing.payButton')}</Button> : null) },
  ];

  return (
    <QueryBlock isPending={sub.isPending} isError={sub.isError} error={sub.error} onRetry={() => sub.refetch()}>
      {sub.data && (
        <Stack gap="6">
          <Reminder v={sub.data} independent={independent} />
          <Section title={independent ? t('manager.billing.subscriptionTitleIndependent') : t('manager.billing.subscriptionTitleManager')}>
            {sub.data.subscription ? (
              <Stack gap="3">
                <HStack><StatusBadge value={sub.data.subscription.status} />{sub.data.entitled ? <Badge colorPalette="green">{independent ? t('manager.billing.publishableIndependent') : t('manager.billing.publishableManager')}</Badge> : <Badge>{t('manager.billing.noPublication')}</Badge>}</HStack>
                <Grid templateColumns={{ base: '1fr', md: 'repeat(3, 1fr)' }} gap="3">
                  <Text fontSize="sm">{t('manager.billing.planLine', { plan: sub.data.plan?.name ?? '', price: eur(sub.data.plan?.amount_cents), days: sub.data.plan?.interval_days ?? '' })}</Text>
                  <Text fontSize="sm">{t('manager.billing.currentPeriodLine', { start: dateFr(sub.data.subscription.current_period_start), end: dateFr(sub.data.subscription.current_period_end) })}</Text>
                  {sub.data.subscription.cancel_at_period_end && <Text fontSize="sm" color="warning">{t('manager.billing.cancelAtPeriodEnd')}</Text>}
                </Grid>
                <HStack gap="2" wrap="wrap">
                  {sub.data.open_payment?.invoice_url && (
                    <Button colorPalette="brand" onClick={() => goToInvoice(sub.data.open_payment!)}>{t('manager.billing.payPendingInvoice')}</Button>
                  )}
                  {['ACTIVE', 'TRIALING', 'PAST_DUE'].includes(sub.data.subscription.status) && !sub.data.open_payment && (
                    <Button variant="outline" onClick={() => call(`${base}/subscription/renew`).then(goToInvoice).catch(() => undefined)}>{t('manager.billing.payNextPeriod')}</Button>
                  )}
                  {sub.data.subscription.status === 'INCOMPLETE' && !sub.data.open_payment && (
                    <Button colorPalette="brand" onClick={() => call(`${base}/subscription`, {}).then(goToInvoice).catch(() => undefined)}>{t('manager.billing.retryPayment')}</Button>
                  )}
                  {['ACTIVE', 'TRIALING'].includes(sub.data.subscription.status) && (sub.data.subscription.cancel_at_period_end ? (
                    <Button variant="outline" onClick={() => call(`${base}/subscription/resume`).catch(() => undefined)}>{t('manager.billing.cancelCancellation')}</Button>
                  ) : (
                    <ActionDialog trigger={t('manager.billing.cancelTrigger')} title={t('manager.billing.cancelTitle')} danger confirmLabel={t('manager.billing.cancelConfirm')}
                      description={t('manager.billing.cancelDescription', { profiles: independent ? t('manager.billing.cancelDescriptionProfilesIndependent') : t('manager.billing.cancelDescriptionProfilesManager') })}
                      onConfirm={() => call(`${base}/subscription/cancel`)} />
                  ))}
                  {sub.data.subscription.status === 'CANCELED' && (
                    <Button colorPalette="brand" onClick={() => call(`${base}/subscription`, {}).then(goToInvoice).catch(() => undefined)}>{t('manager.billing.resubscribe')}</Button>
                  )}
                </HStack>
              </Stack>
            ) : (
              <Stack gap="3">
                <Text>{independent ? t('manager.billing.noSubscriptionIndependent') : t('manager.billing.noSubscriptionManager')}</Text>
                <QueryBlock isPending={plans.isPending} isError={plans.isError} error={plans.error} onRetry={() => plans.refetch()}>
                  {plan ? (
                    <>
                      <HStack justify="space-between" align="center" wrap="wrap" gap="3">
                        <Text fontWeight="semibold">{plan.name} — {eur(plan.amount_cents)}{plan.interval_days === 7 ? t('manager.billing.perWeekSuffix') : ''}</Text>
                        <Button
                          colorPalette="brand"
                          onClick={() => call(`${base}/subscription`, { plan_code: plan.code }).then(goToInvoice).catch(() => undefined)}
                        >
                          {t('manager.billing.subscribeAndPay')}
                        </Button>
                      </HStack>
                      <Text fontSize="sm" color="fg.muted">
                        {t('manager.billing.cryptoPriceNote')}
                      </Text>
                    </>
                  ) : (
                    <Text color="fg.muted">{t('manager.billing.noPlanAvailable')}</Text>
                  )}
                </QueryBlock>
              </Stack>
            )}
            {error && <Text color="danger" role="alert" mt="3">{error}</Text>}
          </Section>
          <Section title={t('manager.billing.paymentsTitle')}>
            <QueryBlock isPending={payments.isPending} isError={payments.isError} error={payments.error} onRetry={() => payments.refetch()}>
              {payments.data && (
                <>
                  <DataTable columns={columns} rows={payments.data.items} empty={t('manager.billing.emptyPayments')} caption={t('manager.billing.paymentsCaption')} />
                  <Pagination page={payments.data.page} totalPages={payments.data.total_pages} onPage={setPage} />
                </>
              )}
            </QueryBlock>
          </Section>
        </Stack>
      )}
    </QueryBlock>
  );
}

function InvoicesInner({ independent }: { independent: boolean }) {
  const t = useT();
  const base = billingBase(independent);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['billing', 'invoices', page], queryFn: ({ signal }) => api<PageOf<Invoice>>(`${base}/invoices?page=${page}`, { signal }) });
  const download = async (inv: Invoice) => {
    setError(null);
    try {
      const blob = await apiBlob(`${base}/invoices/${inv.id}/pdf`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `facture-${inv.number}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(describeError(e));
    }
  };
  const columns: Column<Invoice>[] = [
    { key: 'number', header: t('manager.billing.colNumber'), cell: (i) => i.number },
    { key: 'date', header: t('manager.billing.colIssuedAt'), cell: (i) => dateFr(i.issued_at) },
    { key: 'amount', header: t('manager.billing.colAmount'), cell: (i) => eur(i.amount_cents) },
    { key: 'pdf', header: '', cell: (i) => <Button size="xs" variant="outline" onClick={() => download(i)}>{t('manager.billing.pdfButton')}</Button> },
  ];
  return (
    <Section title={t('manager.billing.invoicesTitle')}>
      <QueryBlock isPending={q.isPending} isError={q.isError} error={q.error} onRetry={() => q.refetch()}>
        {q.data && (
          <>
            <DataTable columns={columns} rows={q.data.items} empty={t('manager.billing.emptyInvoices')} caption={independent ? t('manager.billing.invoicesCaptionIndependent') : t('manager.billing.invoicesCaptionManager')} />
            <Pagination page={q.data.page} totalPages={q.data.total_pages} onPage={setPage} />
          </>
        )}
      </QueryBlock>
      {error && <Text color="danger" role="alert">{error}</Text>}
    </Section>
  );
}

function StatsInner() {
  const t = useT();
  const [days, setDays] = useState(30);
  const q = useQuery({ queryKey: ['manager', 'stats', days], queryFn: ({ signal }) => api<Stats>(`/manager/stats?days=${days}`, { signal }), retry: false });
  const forbidden = q.error instanceof ApiError && q.error.status === 403;
  const columns: Column<Stats['profiles'][number] & { id: string }>[] = [
    { key: 'name', header: t('manager.stats.colProfile'), cell: (p) => p.display_name },
    { key: 'views', header: t('manager.stats.colViews'), cell: (p) => p.views },
    { key: 'contacts', header: t('manager.stats.colContacts'), cell: (p) => p.contact_views },
  ];
  return (
    <Section title={t('manager.stats.title')} action={
      <NativeSelect.Root w="40"><NativeSelect.Field value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label={t('manager.stats.periodAriaLabel')}>
        <option value={7}>{t('manager.stats.period7')}</option><option value={30}>{t('manager.stats.period30')}</option><option value={90}>{t('manager.stats.period90')}</option>
      </NativeSelect.Field></NativeSelect.Root>
    }>
      {forbidden ? (
        <Text color="fg.muted">{t('manager.stats.forbidden')}</Text>
      ) : (
        <QueryBlock isPending={q.isPending} isError={q.isError} error={q.error} onRetry={() => q.refetch()}>
          {q.data && (
            <Stack gap="4">
              <HStack gap="6"><Text>{t('manager.stats.viewsLine', { views: q.data.views })}</Text><Text>{t('manager.stats.contactsLine', { contacts: q.data.contact_views })}</Text></HStack>
              <DataTable columns={columns} rows={q.data.profiles.map((p) => ({ ...p, id: p.profile_id }))} empty={t('manager.stats.emptyProfiles')} caption={t('manager.stats.caption')} />
              <Text fontSize="xs" color="fg.muted">{t('manager.stats.anonymousNote')}</Text>
            </Stack>
          )}
        </QueryBlock>
      )}
    </Section>
  );
}

export function Subscription({ independent = false }: { independent?: boolean }) {
  return <Providers><SubscriptionInner independent={independent} /></Providers>;
}
export function Invoices({ independent = false }: { independent?: boolean }) {
  return <Providers><InvoicesInner independent={independent} /></Providers>;
}
export function ManagerStats() {
  return <Providers><StatsInner /></Providers>;
}
