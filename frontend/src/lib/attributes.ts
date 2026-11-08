// Closed vocabularies of the profile attributes (server: GET /attributes)
// with their display labels. Shared by the editor, the profile page and the
// "Découvrir" filters. Labels are resolved at module load from the current
// URL locale (MPA: every navigation re-evaluates this module).
import { getLocale, translate } from '../i18n/translate';

type Options = [value: string, label: string][];

const locale = getLocale();
const tr = (key: string) => translate(locale, key);

export const hairColors: Options = [
  ['BLONDE', tr('attributes.hair.BLONDE')], ['BROWN', tr('attributes.hair.BROWN')], ['BLACK', tr('attributes.hair.BLACK')],
  ['RED', tr('attributes.hair.RED')], ['GREY', tr('attributes.hair.GREY')], ['OTHER', tr('attributes.hair.OTHER')],
];
export const eyeColors: Options = [
  ['BLUE', tr('attributes.eye.BLUE')], ['GREEN', tr('attributes.eye.GREEN')], ['BROWN', tr('attributes.eye.BROWN')],
  ['HAZEL', tr('attributes.eye.HAZEL')], ['GREY', tr('attributes.eye.GREY')], ['BLACK', tr('attributes.eye.BLACK')], ['OTHER', tr('attributes.eye.OTHER')],
];
export const skinTones: Options = [
  ['FAIR', tr('attributes.skin.FAIR')], ['LIGHT', tr('attributes.skin.LIGHT')], ['MEDIUM', tr('attributes.skin.MEDIUM')],
  ['OLIVE', tr('attributes.skin.OLIVE')], ['TAN', tr('attributes.skin.TAN')], ['BROWN', tr('attributes.skin.BROWN')], ['DARK', tr('attributes.skin.DARK')],
];
export const genders: Options = [
  ['FEMALE', tr('attributes.gender.FEMALE')], ['MALE', tr('attributes.gender.MALE')], ['TRANS_WOMAN', tr('attributes.gender.TRANS_WOMAN')],
  ['TRANS_MAN', tr('attributes.gender.TRANS_MAN')], ['NON_BINARY', tr('attributes.gender.NON_BINARY')],
];
export const bodyTypes: Options = [
  ['SLIM', tr('attributes.bodyType.SLIM')], ['ATHLETIC', tr('attributes.bodyType.ATHLETIC')], ['AVERAGE', tr('attributes.bodyType.AVERAGE')],
  ['CURVY', tr('attributes.bodyType.CURVY')], ['PLUS_SIZE', tr('attributes.bodyType.PLUS_SIZE')], ['MUSCULAR', tr('attributes.bodyType.MUSCULAR')],
];

export function labelOf(options: Options, value: string | null | undefined): string | null {
  if (!value) return null;
  return options.find(([v]) => v === value)?.[1] ?? value;
}
