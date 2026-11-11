import { IconButton, Menu, Portal } from '@chakra-ui/react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { config } from '@fortawesome/fontawesome-svg-core';
import '@fortawesome/fontawesome-svg-core/styles.css';
import { faCheck, faGlobe } from '@fortawesome/free-solid-svg-icons';
import { locales, localeNames, type Locale } from '../i18n/locales';
import { localizePath, translate } from '../i18n/translate';

// Le CSS est importé ci-dessus : on évite l'injection automatique (icônes géantes au premier rendu SSR).
config.autoAddCss = false;

/** Full page navigation on change: each locale is a distinct route prefix. */
export default function LanguageSwitcher({ locale }: { locale: Locale }) {
  const go = (target: Locale) => {
    if (target === locale) return;
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `os_locale=${target}; Max-Age=31536000; Path=/; SameSite=Lax${secure}`;
    window.location.href = `${localizePath(window.location.pathname, target)}${window.location.search}`;
  };
  const label = translate(locale, 'common.languageSwitcherAriaLabel');

  return (
    <Menu.Root onSelect={(d) => go(d.value as Locale)} positioning={{ placement: 'bottom-end' }}>
      <Menu.Trigger asChild>
        <IconButton aria-label={label} title={label} size="sm" variant="outline" borderRadius="full">
          <FontAwesomeIcon icon={faGlobe} />
        </IconButton>
      </Menu.Trigger>
      <Portal>
        <Menu.Positioner>
          <Menu.Content minW="44" maxH="70vh" overflowY="auto">
            {locales.map((l) => (
              <Menu.Item key={l} value={l} lang={l} aria-current={l === locale ? 'true' : undefined}
                fontWeight={l === locale ? 'semibold' : 'normal'} justifyContent="space-between">
                {localeNames[l]}
                {l === locale && <FontAwesomeIcon icon={faCheck} aria-hidden="true" />}
              </Menu.Item>
            ))}
          </Menu.Content>
        </Menu.Positioner>
      </Portal>
    </Menu.Root>
  );
}
