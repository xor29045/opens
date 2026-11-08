import { Box } from '@chakra-ui/react';
import { locales, localeNames, type Locale } from '../i18n/locales';
import { localizePath, translate } from '../i18n/translate';

/** Full page navigation on change: each locale is a distinct Astro route prefix. */
export default function LanguageSwitcher({ locale }: { locale: Locale }) {
  const onChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const target = e.target.value as Locale;
    if (target === locale) return;
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `os_locale=${target}; Max-Age=31536000; Path=/; SameSite=Lax${secure}`;
    const path = localizePath(window.location.pathname, target);
    window.location.href = `${path}${window.location.search}`;
  };

  return (
    <Box
      as="select"
      value={locale}
      onChange={onChange}
      aria-label={translate(locale, 'common.languageSwitcherAriaLabel')}
      fontSize="sm"
      bg="bg.subtle"
      color="fg"
      borderWidth="1px"
      borderColor="border"
      borderRadius="full"
      px="3"
      py="1.5"
      cursor="pointer"
    >
      {locales.map((l) => (
        <option key={l} value={l}>
          {localeNames[l]}
        </option>
      ))}
    </Box>
  );
}
