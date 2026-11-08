import { Box, Button, Container, HStack, Link as CLink, Text } from '@chakra-ui/react';
import { useStore } from '@nanostores/react';
import { sessionAtom, homeOf } from '../lib/auth/session';
import Providers from './Providers';
import SearchBar from './SearchBar';
import LanguageSwitcher from './LanguageSwitcher';
import { defaultLocale, type Locale } from '../i18n/locales';
import { translate } from '../i18n/translate';

// Public navigation. Each Astro island is its own React root, so it carries
// its providers. Shows "Mon espace" only when a session exists in memory.
// Mounted `client:load` (SSR + hydrate): the locale comes in as a prop from
// Astro.locals.locale, never derived from `window`, so server and client
// render the exact same markup.
export default function PublicNavbar({ locale = defaultLocale }: { locale?: Locale }) {
  return (
    <Providers>
      <NavbarInner locale={locale} />
    </Providers>
  );
}

function NavbarInner({ locale }: { locale: Locale }) {
  const session = useStore(sessionAtom);
  return (
    <Box
      as="header"
      position="sticky"
      top="0"
      zIndex="sticky"
      borderBottomWidth="1px"
      borderColor="border"
      bg="rgba(12, 15, 20, 0.86)"
      backdropFilter="blur(10px)"
    >
      <Container maxW="1240px" px="5">
        <HStack justify="space-between" h="16" gap="6">
          <HStack gap="8">
            <a href="/" className="os-wordmark" aria-label={translate(locale, 'common.accueilAriaLabel')}>
              Open<img className="os-wordmark__logo" src="/icon-192.png" alt="" width={28} height={28} />sex
            </a>
          </HStack>
          <HStack gap="3">
            <SearchBar locale={locale} />
            <LanguageSwitcher locale={locale} />
          </HStack>
        </HStack>
      </Container>
    </Box>
  );
}
