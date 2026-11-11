/// <reference path="../.astro/types.d.ts" />

declare namespace App {
  interface Locals {
    /** Set by the middleware from the URL prefix (`/en/...`); `fr` when unprefixed. */
    locale: import('./i18n/locales').Locale;
    /** Route below the locale prefix (`/de/decouvrir` → `/decouvrir`). */
    routePath: string;
  }
}
