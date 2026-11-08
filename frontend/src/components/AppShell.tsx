import type { MouseEvent, ReactNode } from 'react';
import { Box, Container, Flex, HStack, Link as CLink, Stack, Text } from '@chakra-ui/react';
import { useStore } from '@nanostores/react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { config } from '@fortawesome/fontawesome-svg-core';
import '@fortawesome/fontawesome-svg-core/styles.css';
import {
  faGauge,
  faBuilding,
  faUsers,
  faCreditCard,
  faFileInvoice,
  faChartLine,
  faShieldHalved,
  faUser,
  faCircleCheck,
  faEye,
  faIdCard,
  faRightFromBracket,
  type IconDefinition,
} from '@fortawesome/free-solid-svg-icons';
import { sessionAtom, sessionStore, type Role } from '../lib/auth/session';
import { api } from '../lib/api/client';
import LanguageSwitcher from './LanguageSwitcher';
import { getLocale } from '../i18n/translate';
import { useT } from '../i18n/useT';

// Le CSS est importé ci-dessus : on évite l'injection automatique (icônes géantes au premier rendu SSR).
config.autoAddCss = false;

export interface NavItem {
  href: string;
  label: string;
  icon: IconDefinition;
  logout?: boolean;
}

function buildNav(t: ReturnType<typeof useT>): { navByRole: Record<Role, NavItem[]>; independentNav: NavItem[] } {
  const logoutItem: NavItem = { href: '/', label: t('appshell.logoutLabel'), icon: faRightFromBracket, logout: true };
  const navByRole: Record<Role, NavItem[]> = {
    MANAGER: [
      { href: '/gerant/dashboard', label: t('appshell.manager.overview'), icon: faGauge },
      { href: '/gerant/dashboard/etablissement', label: t('appshell.manager.establishment'), icon: faBuilding },
      { href: '/gerant/dashboard/profils', label: t('appshell.manager.profiles'), icon: faUsers },
      { href: '/gerant/dashboard/abonnement', label: t('appshell.manager.subscription'), icon: faCreditCard },
      { href: '/gerant/dashboard/factures', label: t('appshell.manager.invoices'), icon: faFileInvoice },
      { href: '/gerant/dashboard/statistiques', label: t('appshell.manager.stats'), icon: faChartLine },
      { href: '/gerant/dashboard/compte', label: t('appshell.manager.security'), icon: faShieldHalved },
      logoutItem,
    ],
    PROFESSIONAL: [
      { href: '/pro/dashboard', label: t('appshell.professional.profile'), icon: faUser },
      { href: '/pro/dashboard/statut', label: t('appshell.professional.status'), icon: faCircleCheck },
      { href: '/pro/dashboard/apercu', label: t('appshell.professional.preview'), icon: faEye },
      { href: '/pro/dashboard/compte', label: t('appshell.professional.security'), icon: faShieldHalved },
      logoutItem,
    ],
    ADMIN: [
      { href: '/admin', label: t('appshell.admin.dashboard'), icon: faGauge },
      { href: '/admin/etablissements', label: t('appshell.admin.establishments'), icon: faBuilding },
      { href: '/admin/profils', label: t('appshell.admin.profiles'), icon: faIdCard },
      { href: '/admin/utilisateurs', label: t('appshell.admin.users'), icon: faUsers },
      { href: '/admin/abonnements', label: t('appshell.admin.subscriptions'), icon: faCreditCard },
      logoutItem,
    ],
  };

  // Same space as a professional, plus what a manager would handle for her (ADR-028).
  const independentNav: NavItem[] = [
    { href: '/independant/dashboard', label: t('appshell.independent.profile'), icon: faUser },
    { href: '/independant/dashboard/informations', label: t('appshell.independent.informations'), icon: faIdCard },
    { href: '/independant/dashboard/statut', label: t('appshell.independent.status'), icon: faCircleCheck },
    { href: '/independant/dashboard/apercu', label: t('appshell.independent.preview'), icon: faEye },
    { href: '/independant/dashboard/abonnement', label: t('appshell.independent.subscription'), icon: faCreditCard },
    { href: '/independant/dashboard/compte', label: t('appshell.independent.security'), icon: faShieldHalved },
    logoutItem,
  ];
  return { navByRole, independentNav };
}

export default function AppShell({ role, title, children }: { role: Role; title: string; children: ReactNode }) {
  const session = useStore(sessionAtom);
  const t = useT();
  const path = typeof window !== 'undefined' ? window.location.pathname : '';
  const { navByRole, independentNav } = buildNav(t);
  const items = role === 'PROFESSIONAL' && session.user?.independent ? independentNav : navByRole[role];

  const logout = async () => {
    try {
      await api('/auth/logout', { method: 'POST', auth: true });
    } catch {
      // The session is dropped locally in every case.
    }
    sessionStore.clear();
    window.location.replace('/');
  };
  const onItemClick = (item: NavItem) => (e: MouseEvent) => {
    if (!item.logout) return;
    e.preventDefault();
    void logout();
  };

  return (
    <Flex minH="100vh" direction="column">
      <Box as="header" borderBottomWidth="1px" borderColor="border" bg="bg">
        <Container maxW="7xl">
          <HStack justify="space-between" py="3" wrap="wrap" gap="3">
            <HStack gap="3">
              <CLink href="/" fontWeight="bold">Opensex</CLink>
              <Text color="fg.muted" fontSize="sm">/ {title}</Text>
            </HStack>
            <LanguageSwitcher locale={getLocale()} />
          </HStack>

          {/* Desktop : menu texte dans le header */}
          <Stack
            as="nav"
            aria-label={t('appshell.navAriaLabel')}
            direction="row"
            gap="4"
            pb="3"
            wrap="wrap"
            display={{ base: 'none', lg: 'flex' }}
          >
            {items.map((item) => (
              <CLink
                key={item.href}
                href={item.href}
                onClick={onItemClick(item)}
                fontSize="sm"
                fontWeight={path === item.href ? 'semibold' : 'normal'}
                color={path === item.href ? 'accent.fg' : 'fg.muted'}
                aria-current={path === item.href ? 'page' : undefined}
              >
                {item.label}
              </CLink>
            ))}
          </Stack>
        </Container>
      </Box>

      <Container as="main" maxW="7xl" pt="6" pb={{ base: '28', lg: '6' }} flex="1" w="full">
        {children}
      </Container>

      {/* Mobile + tablette : barre flottante d’icônes en bas */}
      <Box
        as="nav"
        aria-label={t('appshell.navAriaLabel')}
        display={{ base: 'block', lg: 'none' }}
        position="fixed"
        zIndex="sticky"
        left="calc(env(safe-area-inset-left, 0px) + 12px)"
        right="calc(env(safe-area-inset-right, 0px) + 12px)"
        bottom="calc(env(safe-area-inset-bottom, 0px) + 12px)"
        mx="auto"
        maxW="md"
        bg="bg"
        borderWidth="1px"
        borderColor="border"
        borderRadius="2xl"
        boxShadow="lg"
        p="1.5"
      >
        <HStack gap="1" justify="space-around">
          {items.map((item) => {
            const active = path === item.href;
            return (
              <CLink
                key={item.href}
                href={item.href}
                onClick={onItemClick(item)}
                aria-label={item.label}
                title={item.label}
                aria-current={active ? 'page' : undefined}
                flex="1"
                minW="0"
                h="11"
                display="flex"
                alignItems="center"
                justifyContent="center"
                borderRadius="xl"
                fontSize="lg"
                textDecoration="none"
                color={active ? 'accent.fg' : 'fg.muted'}
                bg={active ? 'bg.muted' : 'transparent'}
                _hover={{ textDecoration: 'none', bg: 'bg.muted' }}
              >
                <FontAwesomeIcon icon={item.icon} fixedWidth aria-hidden="true" />
              </CLink>
            );
          })}
        </HStack>
      </Box>
    </Flex>
  );
}
