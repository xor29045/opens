import type { ComponentType } from 'react';
import { Stack } from '@chakra-ui/react';
import Providers from '../components/Providers';
import Guard from '../components/Guard';
import ErrorBoundary from '../components/ErrorBoundary';
import AppShell from '../components/AppShell';
import type { Role } from '../lib/auth/session';
import ManagerOverview from './manager/ManagerOverview';
import EstablishmentForm from './manager/EstablishmentForm';
import ProfilesList from './manager/ProfilesList';
import { Subscription, Invoices, ManagerStats } from './manager/Billing';
import ProfileEditor from './profile/ProfileEditor';
import { ProStatus, ProPreview } from './pro/ProPages';
import Security from './account/Security';
import { AdminDashboard, AdminEstablishments, AdminProfiles, AdminUsers, AdminBilling } from './admin/AdminPages';
import { getLocale, translate } from '../i18n/translate';

/**
 * One `client:only` island per private page (§6.1): providers, client-side
 * guard (UX only — the API enforces access), shell and page content.
 * Props stay serialisable (a page key and an optional id). Titles are
 * resolved once at module load from the URL locale (MPA: every navigation
 * re-evaluates this module, so this stays correct across locale switches).
 */
const locale = getLocale();
const tr = (key: string) => translate(locale, key);

const pages: Record<string, { role: Role; independent?: boolean; title: string; component: ComponentType<{ id?: string }> }> = {
  'manager.overview': { role: 'MANAGER', title: tr('space.managerOverview'), component: ManagerOverview },
  'manager.establishment': { role: 'MANAGER', title: tr('space.managerEstablishment'), component: () => <EstablishmentForm /> },
  'manager.profiles': { role: 'MANAGER', title: tr('space.managerProfiles'), component: ProfilesList },
  'manager.profile': { role: 'MANAGER', title: tr('space.managerProfile'), component: ({ id }) => <ProfileEditor mode="manager" id={id} /> },
  'manager.subscription': { role: 'MANAGER', title: tr('space.managerSubscription'), component: () => <Subscription /> },
  'manager.invoices': { role: 'MANAGER', title: tr('space.managerInvoices'), component: () => <Invoices /> },
  'manager.stats': { role: 'MANAGER', title: tr('space.managerStats'), component: ManagerStats },
  'manager.security': { role: 'MANAGER', title: tr('space.managerSecurity'), component: Security },
  'pro.profile': { role: 'PROFESSIONAL', title: tr('space.proProfile'), component: () => <ProfileEditor mode="professional" /> },
  'pro.status': { role: 'PROFESSIONAL', title: tr('space.proStatus'), component: () => <ProStatus /> },
  'pro.preview': { role: 'PROFESSIONAL', title: tr('space.proPreview'), component: ProPreview },
  'pro.security': { role: 'PROFESSIONAL', title: tr('space.proSecurity'), component: Security },
  'independent.profile': { role: 'PROFESSIONAL', independent: true, title: tr('space.independentProfile'), component: () => <ProfileEditor mode="professional" /> },
  'independent.informations': { role: 'PROFESSIONAL', independent: true, title: tr('space.independentInformations'), component: () => <EstablishmentForm independent /> },
  'independent.status': { role: 'PROFESSIONAL', independent: true, title: tr('space.independentStatus'), component: () => <ProStatus independent /> },
  'independent.preview': { role: 'PROFESSIONAL', independent: true, title: tr('space.independentPreview'), component: ProPreview },
  'independent.billing': {
    role: 'PROFESSIONAL',
    independent: true,
    title: tr('space.independentBilling'),
    component: () => <Stack gap="6"><Subscription independent /><Invoices independent /></Stack>,
  },
  'independent.security': { role: 'PROFESSIONAL', independent: true, title: tr('space.independentSecurity'), component: Security },
  'admin.dashboard': { role: 'ADMIN', title: tr('space.adminDashboard'), component: AdminDashboard },
  'admin.establishments': { role: 'ADMIN', title: tr('space.adminEstablishments'), component: AdminEstablishments },
  'admin.profiles': { role: 'ADMIN', title: tr('space.adminProfiles'), component: AdminProfiles },
  'admin.users': { role: 'ADMIN', title: tr('space.adminUsers'), component: AdminUsers },
  'admin.billing': { role: 'ADMIN', title: tr('space.adminBilling'), component: AdminBilling },
};

export default function Space({ page, id }: { page: string; id?: string }) {
  const def = pages[page];
  if (!def) return null;
  const Content = def.component;
  return (
    <Providers>
      <Guard role={def.role} independent={def.independent}>
        <AppShell role={def.role} title={def.title}>
          <ErrorBoundary>
            <Content id={id} />
          </ErrorBoundary>
        </AppShell>
      </Guard>
    </Providers>
  );
}
