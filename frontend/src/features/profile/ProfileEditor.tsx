import { useEffect, useState, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useStore } from '@nanostores/react';
import { z } from 'zod';
import { Button, Field, Grid, Heading, HStack, Input, NativeSelect, Stack, Text, Textarea, Checkbox, Box } from '@chakra-ui/react';
import Providers from '../../components/Providers';
import { Section, StatusBadge } from '../../components/ui';
import { QueryBlock, ActionDialog } from '../dashboard/shared';
import { api } from '../../lib/api/client';
import { ApiError, describeError, messageFor } from '../../lib/api/problem';
import { zodResolver } from '../../lib/forms';
import { reasonLabel } from '../../lib/format';
import { sessionAtom } from '../../lib/auth/session';
import { profileBase, profileLabels, contactTypes, visibilities, type Profile, type Category, type Contact } from './profileApi';
import PhotoManager from './PhotoManager';
import { LocationSection, locationBody, locationPending, sameLocation, useLocationSource, type LocationValue } from './LocationCard';
import { bodyTypes, eyeColors, genders, hairColors, skinTones } from '../../lib/attributes';
import { RoseIcon } from '../../components/Rose';
import { useT } from '../../i18n/useT';

const text = (max: number) => z.string().trim().max(max, 'too_long');
const profileSchema = z.object({
  display_name: z.string().trim().min(1, 'required').max(60, 'too_long'),
  headline: text(120),
  description: text(5000),
  age: z.string().refine((v) => v === '' || (Number.isInteger(Number(v)) && Number(v) >= 18 && Number(v) <= 99), 'out_of_range'),
  height_cm: z.string().refine((v) => v === '' || (Number(v) >= 120 && Number(v) <= 230), 'out_of_range'),
  weight_kg: z.string().refine((v) => v === '' || (Number(v) >= 35 && Number(v) <= 250), 'out_of_range'),
  hair_color: z.string(),
  eye_color: z.string(),
  body_type: z.string(),
  languages: z.string(),
  gender: z.string(),
  skin_tone: z.string(),
  tattoos: z.string(),
  piercings: z.string(),
  smoker: z.string(),
});
type FormValues = z.infer<typeof profileSchema>;

const rateSchema = z.array(z.object({
  label: z.string().trim().min(1, 'required').max(60, 'too_long'),
  duration: z.string(),
  price: z.string().refine((v) => Number(v.replace(',', '.')) > 0, 'out_of_range'),
})).min(1, 'must_contain_1_to_15_items').max(15, 'must_contain_1_to_15_items');

function FieldError({ msg }: { msg?: string }) {
  return msg ? <Field.ErrorText>{msg}</Field.ErrorText> : null;
}

function toForm(p: Profile): FormValues {
  const attrs = p.extra_attributes as Record<string, string>;
  return {
    display_name: p.display_name, headline: p.headline, description: p.description,
    age: p.age ? String(p.age) : '', height_cm: p.height_cm ? String(p.height_cm) : '', weight_kg: p.weight_kg ? String(p.weight_kg) : '',
    hair_color: p.hair_color ?? '', eye_color: p.eye_color ?? '', body_type: p.body_type ?? '',
    languages: p.languages.join(', '),
    gender: attrs.gender ?? '', skin_tone: attrs.skin_tone ?? '', tattoos: attrs.tattoos ?? '', piercings: attrs.piercings ?? '', smoker: attrs.smoker ?? '',
  };
}

function extraFrom(v: FormValues): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of ['gender', 'skin_tone', 'tattoos', 'piercings', 'smoker'] as const) if (v[k]) out[k] = v[k];
  return out;
}

type RateRow = { label: string; duration: string; price: string };
type ContactRow = { type: Contact['type']; value: string; visibility: Contact['visibility'] };

const ratesOf = (p: Profile): RateRow[] =>
  p.rates.map((r) => ({ label: r.label, duration: r.duration_minutes ? String(r.duration_minutes) : '', price: String(r.amount_cents / 100) }));
const contactsOf = (p: Profile): ContactRow[] => p.contacts.map((c) => ({ type: c.type, value: c.value, visibility: c.visibility }));
const categoriesOf = (p: Profile) => p.categories.map((c) => c.id);
const sameJSON = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const sameSet = (a: string[], b: string[]) => sameJSON([...a].sort(), [...b].sort());

function ProfileForm({ mode, id, profile }: { mode: 'manager' | 'professional'; id?: string; profile: Profile }) {
  const t = useT();
  const independent = !!useStore(sessionAtom).user?.independent;
  const qc = useQueryClient();
  const base = profileBase(mode, id);
  const key = ['profile', mode, id ?? 'me'];
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  // Each block keeps its own state and the value last saved; only the blocks
  // that changed are sent by the single "Save" button.
  const form = useForm<FormValues>({ defaultValues: toForm(profile), resolver: zodResolver(profileSchema) });
  const { register, reset, setError, trigger, getValues, formState: { errors, isDirty } } = form;
  const [rates, setRates] = useState(() => ratesOf(profile));
  const [savedRates, setSavedRates] = useState(rates);
  const [categories, setCategories] = useState(() => categoriesOf(profile));
  const [savedCategories, setSavedCategories] = useState(categories);
  const [contacts, setContacts] = useState(() => contactsOf(profile));
  const [savedContacts, setSavedContacts] = useState(contacts);
  const source = useLocationSource(mode, id, independent, profile);
  const [location, setLocation] = useState<LocationValue | null>(source.initial);
  const [savedLocation, setSavedLocation] = useState<LocationValue | null>(source.initial);
  // An independent's location loads with her establishment, after the profile.
  useEffect(() => {
    if (!location && source.initial) {
      setLocation(source.initial);
      setSavedLocation(source.initial);
    }
  }, [source.initial, location]);

  const [errorsBy, setErrorsBy] = useState<Partial<Record<'rates' | 'categories' | 'contacts' | 'location', string>>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const ratesDirty = !sameJSON(rates, savedRates);
  const categoriesDirty = !sameSet(categories, savedCategories);
  const contactsDirty = !sameJSON(contacts, savedContacts);
  const locationDirty = !!location && !!savedLocation && (!sameLocation(location, savedLocation) || locationPending(location));
  const dirty = isDirty || ratesDirty || categoriesDirty || contactsDirty || locationDirty;

  const apiMessage = (e: unknown, fallback: string) => (e instanceof ApiError && e.fields[0] ? messageFor(e.fields[0].code) : fallback);

  const saveAll = async () => {
    setSaved(null);
    setServerError(null);
    const errs: typeof errorsBy = {};
    // Validate every block before sending anything.
    const profileValid = !isDirty || (await trigger());
    if (ratesDirty) {
      const parsed = rateSchema.safeParse(rates);
      if (!parsed.success) errs.rates = messageFor(parsed.error.issues[0]?.message ?? '');
    }
    if (location && locationPending(location)) errs.location = t('location.pickFromList');
    if (!profileValid || Object.keys(errs).length) {
      setErrorsBy(errs);
      setServerError(t('profileEditor.checkFields'));
      return;
    }

    setSaving(true);
    let profileFailed = false;
    // A failing block keeps its edits; the others are saved anyway.
    if (isDirty) {
      const v = getValues();
      try {
        await api(base, {
          method: 'PUT',
          body: {
            display_name: v.display_name, headline: v.headline, description: v.description,
            age: v.age ? Number(v.age) : null, height_cm: v.height_cm ? Number(v.height_cm) : null, weight_kg: v.weight_kg ? Number(v.weight_kg) : null,
            hair_color: v.hair_color || null, eye_color: v.eye_color || null, body_type: v.body_type || null,
            languages: v.languages.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
            extra_attributes: extraFrom(v),
          },
        });
        reset(v);
      } catch (e) {
        if (e instanceof ApiError) {
          for (const f of e.fields) if (f.field in v) setError(f.field as keyof FormValues, { type: f.code, message: f.code });
        }
        profileFailed = true;
      }
    }
    if (categoriesDirty) {
      try {
        await api(`${base}/categories`, { method: 'PUT', body: { category_ids: categories } });
        setSavedCategories(categories);
      } catch (e) {
        errs.categories = apiMessage(e, t('profileEditor.categories.saveError'));
      }
    }
    if (ratesDirty) {
      try {
        await api(`${base}/rates`, {
          method: 'PUT',
          body: { rates: rates.map((r) => ({
            label: r.label.trim(), duration_minutes: r.duration ? Number(r.duration) : null,
            amount_cents: Math.round(Number(r.price.replace(',', '.')) * 100),
          })) },
        });
        setSavedRates(rates);
      } catch (e) {
        errs.rates = apiMessage(e, t('profileEditor.rates.saveError'));
      }
    }
    if (contactsDirty) {
      const kept = contacts.filter((r) => r.value.trim());
      try {
        await api(`${base}/contacts`, { method: 'PUT', body: { contacts: kept } });
        setContacts(kept);
        setSavedContacts(kept);
      } catch (e) {
        errs.contacts = apiMessage(e, t('profileEditor.contacts.saveError'));
      }
    }
    if (locationDirty && location) {
      try {
        await api(source.saveUrl, { method: 'PUT', body: locationBody(location) });
        setSavedLocation(location);
      } catch (e) {
        errs.location = apiMessage(e, t('profileEditor.networkError'));
      }
    }
    setSaving(false);
    setErrorsBy(errs);
    await Promise.all([refresh(), qc.invalidateQueries({ queryKey: ['manager'] })]);
    if (profileFailed || Object.keys(errs).length) setServerError(t('profileEditor.checkFields'));
    else setSaved(t('profileEditor.saved'));
  };

  return (
    <Stack gap="6">
      {mode === 'professional' && !independent && (
        <Box p="4" borderRadius="xl" borderWidth="1px" borderColor="brand.emphasized" bg="brand.subtle">
          <Text fontSize="xs" textTransform="uppercase" letterSpacing="wider" color="fg.muted">{t('profileEditor.yourHouseLabel')}</Text>
          <Heading size="lg">{profile.establishment.display_name}</Heading>
          <Text fontSize="sm" color="fg.muted">{t('profileEditor.managedByHouseNotice')}</Text>
        </Box>
      )}
      <Section title={t('profileEditor.publicationSectionTitle')} action={<StatusBadge value={profile.status} />}>
        <Stack gap="2">
          {profile.publication.published ? (
            <Text color="success">
              {profile.publication.published_at
                ? t('profileEditor.publishedWithDate', { date: new Date(profile.publication.published_at).toLocaleDateString('fr-FR') })
                : t('profileEditor.publishedNoDate')}
            </Text>
          ) : (
            <>
              <Text color="fg.muted">{t('profileEditor.notPublishedReasons')}</Text>
              <ul>
                {profile.publication.reasons.map((r) => <li key={r}>{reasonLabel(r, independent)}</li>)}
              </ul>
            </>
          )}
          {profile.is_hidden && (
            <Text color="danger">
              {profile.hidden_reason
                ? t('profileEditor.hiddenByPlatformWithReason', { reason: profile.hidden_reason })
                : t('profileEditor.hiddenByPlatform')}
            </Text>
          )}
          {profile.last_edit.by && (
            <Text fontSize="xs" color="fg.muted">
              {t('profileEditor.lastEditBy', { by: profile.last_edit.by, role: profile.last_edit.role })}
            </Text>
          )}
        </Stack>
      </Section>

      <Section title={t('profileEditor.identitySectionTitle')}>
        <Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap="4">
          <Field.Root invalid={!!errors.display_name} required>
            <Field.Label>{t('profileEditor.displayNameLabel')}</Field.Label>
            <Input {...register('display_name')} maxLength={60} />
            <FieldError msg={errors.display_name && messageFor(errors.display_name.message ?? '')} />
          </Field.Root>
          <Field.Root invalid={!!errors.headline}>
            <Field.Label>{t('profileEditor.headlineLabel')}</Field.Label>
            <Input {...register('headline')} maxLength={120} />
            <FieldError msg={errors.headline && messageFor(errors.headline.message ?? '')} />
          </Field.Root>
          <Field.Root invalid={!!errors.age}>
            <Field.Label>{t('profileEditor.ageLabel')}</Field.Label>
            <Input type="number" inputMode="numeric" min={18} max={99} {...register('age')} />
            <FieldError msg={errors.age && messageFor(errors.age.message ?? '')} />
            <Field.HelperText>{t('profileEditor.ageHelp')}</Field.HelperText>
          </Field.Root>
          <Field.Root invalid={!!errors.height_cm}>
            <Field.Label>{t('profileEditor.heightLabel')}</Field.Label>
            <Input type="number" inputMode="numeric" {...register('height_cm')} />
            <FieldError msg={errors.height_cm && messageFor(errors.height_cm.message ?? '')} />
          </Field.Root>
          <Field.Root invalid={!!errors.weight_kg}>
            <Field.Label>{t('profileEditor.weightLabel')}</Field.Label>
            <Input type="number" inputMode="numeric" {...register('weight_kg')} />
            <FieldError msg={errors.weight_kg && messageFor(errors.weight_kg.message ?? '')} />
          </Field.Root>
          <Field.Root>
            <Field.Label>{t('profileEditor.hairLabel')}</Field.Label>
            <NativeSelect.Root><NativeSelect.Field {...register('hair_color')}>
              <option value="">—</option>
              {hairColors.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </NativeSelect.Field></NativeSelect.Root>
          </Field.Root>
          <Field.Root>
            <Field.Label>{t('profileEditor.eyeLabel')}</Field.Label>
            <NativeSelect.Root><NativeSelect.Field {...register('eye_color')}>
              <option value="">—</option>
              {eyeColors.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </NativeSelect.Field></NativeSelect.Root>
          </Field.Root>
          <Field.Root>
            <Field.Label>{t('profileEditor.bodyTypeLabel')}</Field.Label>
            <NativeSelect.Root><NativeSelect.Field {...register('body_type')}>
              <option value="">—</option>
              {bodyTypes.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </NativeSelect.Field></NativeSelect.Root>
          </Field.Root>
          <Field.Root>
            <Field.Label>{t('profileEditor.languagesLabel')}</Field.Label>
            <Input {...register('languages')} placeholder={t('profileEditor.languagesPlaceholder')} />
          </Field.Root>
          <Field.Root>
            <Field.Label>{t('profileEditor.genderLabel')}</Field.Label>
            <NativeSelect.Root><NativeSelect.Field {...register('gender')}>
              <option value="">{t('profileEditor.notSpecified')}</option>
              {genders.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </NativeSelect.Field></NativeSelect.Root>
          </Field.Root>
          <Field.Root>
            <Field.Label>{t('profileEditor.skinToneLabel')}</Field.Label>
            <NativeSelect.Root><NativeSelect.Field {...register('skin_tone')}>
              <option value="">{t('profileEditor.notSpecifiedFem')}</option>
              {skinTones.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </NativeSelect.Field></NativeSelect.Root>
          </Field.Root>
          <Field.Root>
            <Field.Label>{t('profileEditor.tattoosLabel')}</Field.Label>
            <NativeSelect.Root><NativeSelect.Field {...register('tattoos')}>
              <option value="">{t('profileEditor.notSpecified')}</option><option value="true">{t('profileEditor.yes')}</option><option value="false">{t('profileEditor.no')}</option>
            </NativeSelect.Field></NativeSelect.Root>
          </Field.Root>
          <Field.Root>
            <Field.Label>{t('profileEditor.piercingsLabel')}</Field.Label>
            <NativeSelect.Root><NativeSelect.Field {...register('piercings')}>
              <option value="">{t('profileEditor.notSpecified')}</option><option value="true">{t('profileEditor.yes')}</option><option value="false">{t('profileEditor.no')}</option>
            </NativeSelect.Field></NativeSelect.Root>
          </Field.Root>
          <Field.Root>
            <Field.Label>{t('profileEditor.smokerLabel')}</Field.Label>
            <NativeSelect.Root><NativeSelect.Field {...register('smoker')}>
              <option value="">{t('profileEditor.notSpecified')}</option><option value="true">{t('profileEditor.yes')}</option><option value="false">{t('profileEditor.no')}</option>
            </NativeSelect.Field></NativeSelect.Root>
          </Field.Root>
        </Grid>
        <Field.Root mt="4" invalid={!!errors.description}>
          <Field.Label>{t('profileEditor.descriptionLabel')}</Field.Label>
          <Textarea rows={6} {...register('description')} maxLength={5000} />
          <Field.HelperText>{t('profileEditor.descriptionHelp')}</Field.HelperText>
        </Field.Root>
      </Section>

      {location && <LocationSection hint={source.hint} value={location} onChange={setLocation} error={errorsBy.location} />}
      <PhotoManager base={base} photos={profile.photos} onChange={refresh} />
      <RatesSection rows={rates} setRows={setRates} error={errorsBy.rates} />
      <CategoriesSection ids={categories} setIds={setCategories} error={errorsBy.categories} />
      <ContactsSection rows={contacts} setRows={setContacts} error={errorsBy.contacts} />
      {mode === 'manager' && id && <ManagerLifecycle profile={profile} base={base} onChange={refresh} />}

      <Box as="form" onSubmit={(e: FormEvent) => { e.preventDefault(); void saveAll(); }} noValidate
        p="4" borderWidth="1px" borderColor="border" borderRadius="xl" bg="bg.subtle">
        <HStack gap="3" wrap="wrap">
          <Button type="submit" colorPalette="brand" size="lg" disabled={!dirty || saving} loading={saving}>{t('profileEditor.saveAll')}</Button>
          {dirty && !saving && <Text fontSize="sm" color="fg.muted">{t('profileEditor.unsavedChanges')}</Text>}
          {saved && !dirty && <Text color="success" role="status">{saved}</Text>}
        </HStack>
        {serverError && <Text color="danger" role="alert" mt="2">{serverError}</Text>}
        <Text fontSize="xs" color="fg.muted" mt="2">{t('profileEditor.photosSavedImmediately')}</Text>
      </Box>
    </Stack>
  );
}

function RatesSection({ rows, setRows, error }: { rows: RateRow[]; setRows: (r: RateRow[]) => void; error?: string }) {
  const t = useT();
  return (
    <Section title={t('profileEditor.rates.sectionTitle')} action={<Button size="xs" variant="outline" onClick={() => setRows([...rows, { label: '', duration: '', price: '' }])} disabled={rows.length >= 15}>{t('profileEditor.rates.addButton')}</Button>}>
      <Stack gap="3">
        {rows.length === 0 && <Text color="fg.muted">{t('profileEditor.rates.empty')}</Text>}
        {rows.map((r, i) => (
          <HStack key={i} align="flex-end" wrap="wrap">
            <Field.Root w={{ base: 'full', md: '48' }}>
              <Field.Label>{t('profileEditor.rates.labelLabel')}</Field.Label>
              <Input value={r.label} maxLength={60} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            </Field.Root>
            <Field.Root w="28">
              <Field.Label>{t('profileEditor.rates.durationLabel')}</Field.Label>
              <Input type="number" value={r.duration} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, duration: e.target.value } : x)))} />
            </Field.Root>
            <Field.Root w="32">
              <Field.Label>{t('profileEditor.rates.amountLabelPrefix')} <RoseIcon />{t('profileEditor.rates.amountLabelSuffix')}</Field.Label>
              <Input inputMode="decimal" value={r.price} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} />
            </Field.Root>
            <Button size="sm" variant="ghost" aria-label={t('profileEditor.rates.removeAriaLabel', { index: i + 1 })} onClick={() => setRows(rows.filter((_, j) => j !== i))}>{t('profileEditor.rates.removeButton')}</Button>
          </HStack>
        ))}
        {error && <Text color="danger" role="alert">{error}</Text>}
      </Stack>
    </Section>
  );
}

function CategoriesSection({ ids, setIds, error }: { ids: string[]; setIds: (ids: string[]) => void; error?: string }) {
  const t = useT();
  const all = useQuery({ queryKey: ['categories'], queryFn: ({ signal }) => api<{ items: Category[] }>('/categories', { auth: false, signal }) });
  return (
    <Section title={t('profileEditor.categories.sectionTitle')}>
      <QueryBlock isPending={all.isPending} isError={all.isError} error={all.error} onRetry={() => all.refetch()}>
        <Stack gap="3">
          <Stack gap="2">
            {(all.data?.items ?? []).filter((c) => c.parent_id).map((c) => (
              <Checkbox.Root key={c.id} checked={ids.includes(c.id)} onCheckedChange={(d) => setIds(d.checked ? [...ids, c.id] : ids.filter((x) => x !== c.id))}>
                <Checkbox.HiddenInput />
                <Checkbox.Control />
                <Checkbox.Label>{c.name}</Checkbox.Label>
              </Checkbox.Root>
            ))}
          </Stack>
          {error && <Text color="danger" role="alert">{error}</Text>}
        </Stack>
      </QueryBlock>
    </Section>
  );
}

function ContactsSection({ rows, setRows, error }: { rows: ContactRow[]; setRows: (r: ContactRow[]) => void; error?: string }) {
  const t = useT();
  return (
    <Section title={t('profileEditor.contacts.sectionTitle')} action={<Button size="xs" variant="outline" onClick={() => setRows([...rows, { type: 'PHONE', value: '', visibility: 'PUBLIC' }])}>{t('profileEditor.contacts.addButton')}</Button>}>
      <Stack gap="3">
        <Text fontSize="sm" color="fg.muted">
          {t('profileEditor.contacts.visibilityNote')}
        </Text>
        {rows.map((r, i) => (
          <HStack key={i} align="flex-end" wrap="wrap">
            <Field.Root w="40">
              <Field.Label>{t('profileEditor.contacts.typeLabel')}</Field.Label>
              <NativeSelect.Root><NativeSelect.Field value={r.type} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, type: e.target.value as typeof x.type } : x)))}>
                {contactTypes.map((ct) => <option key={ct} value={ct}>{profileLabels.contactType[ct]}</option>)}
              </NativeSelect.Field></NativeSelect.Root>
            </Field.Root>
            <Field.Root w={{ base: 'full', md: '64' }}>
              <Field.Label>{t('profileEditor.contacts.valueLabel')}</Field.Label>
              <Input value={r.value} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
            </Field.Root>
            <Field.Root w="44">
              <Field.Label>{t('profileEditor.contacts.visibilityLabel')}</Field.Label>
              <NativeSelect.Root><NativeSelect.Field value={r.visibility} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, visibility: e.target.value as typeof x.visibility } : x)))}>
                {visibilities.map((v) => <option key={v} value={v}>{profileLabels.visibility[v]}</option>)}
              </NativeSelect.Field></NativeSelect.Root>
            </Field.Root>
            <Button size="sm" variant="ghost" aria-label={t('profileEditor.contacts.removeAriaLabel', { index: i + 1 })} onClick={() => setRows(rows.filter((_, j) => j !== i))}>{t('profileEditor.contacts.removeButton')}</Button>
          </HStack>
        ))}
        {error && <Text color="danger" role="alert">{error}</Text>}
      </Stack>
    </Section>
  );
}

function ManagerLifecycle({ profile, base, onChange }: { profile: Profile; base: string; onChange: () => void }) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const run = async (path: string, method: 'POST' | 'DELETE', body?: unknown) => {
    setError(null);
    try {
      await api(`${base}${path}`, { method, body });
      onChange();
    } catch (e) {
      setError(describeError(e));
      throw e;
    }
  };
  // Without a subscription the house cannot put profiles in service.
  const noSubscription = profile.publication.reasons.includes('ESTABLISHMENT_SUBSCRIPTION_INACTIVE');
  const canActivate = !noSubscription && (profile.status === 'DRAFT' || profile.status === 'ARCHIVED');
  return (
    <Section title={t('profileEditor.lifecycle.sectionTitle')}>
      <Stack gap="3">
        {noSubscription && profile.status !== 'ACTIVE' && (
          <Text fontSize="sm" color="warning">
            {t('profileEditor.lifecycle.noSubscriptionWarning')}{' '}
            <a href="/gerant/dashboard/abonnement">{t('profileEditor.lifecycle.subscribeLink')}</a>
          </Text>
        )}
        <HStack wrap="wrap" gap="2">
          <Button size="sm" colorPalette="brand" disabled={!canActivate} onClick={() => run('/activate', 'POST').catch(() => undefined)}>{t('profileEditor.lifecycle.activateButton')}</Button>
          <ActionDialog trigger={t('profileEditor.lifecycle.archiveTrigger')} title={t('profileEditor.lifecycle.archiveTitle')} danger
            description={t('profileEditor.lifecycle.archiveDescription')}
            confirmLabel={t('profileEditor.lifecycle.archiveConfirm')} onConfirm={() => run('/archive', 'POST')} />
          {profile.linked_account && profile.linked_account.status === 'ACTIVE' && (
            <ActionDialog trigger={t('profileEditor.lifecycle.suspendAccountTrigger')} title={t('profileEditor.lifecycle.suspendAccountTitle')} withReason danger
              description={t('profileEditor.lifecycle.suspendAccountDescription')} confirmLabel={t('profileEditor.lifecycle.suspendAccountConfirm')}
              onConfirm={(reason) => run('/account/suspend', 'POST', { reason })} />
          )}
          {profile.linked_account && profile.linked_account.status === 'SUSPENDED' && (
            <Button size="sm" variant="outline" onClick={() => run('/account/restore', 'POST').catch(() => undefined)}>{t('profileEditor.lifecycle.restoreAccountButton')}</Button>
          )}
          {profile.linked_account && (
            <ActionDialog trigger={t('profileEditor.lifecycle.resetPasswordTrigger')} title={t('profileEditor.lifecycle.resetPasswordTitle')} withReason
              description={t('profileEditor.lifecycle.resetPasswordDescription')}
              confirmLabel={t('profileEditor.lifecycle.resetPasswordConfirm')} onConfirm={async (reason) => {
                const r = await api<{ temporary_password: string }>(`${base}/account/password-reset`, { method: 'POST', body: { reason } });
                setError(t('profileEditor.lifecycle.temporaryPasswordMessage', { password: r.temporary_password }));
                onChange();
              }} />
          )}
          <ActionDialog trigger={t('profileEditor.lifecycle.deleteTrigger')} title={t('profileEditor.lifecycle.deleteTitle')} danger
            description={t('profileEditor.lifecycle.deleteDescription')} confirmLabel={t('profileEditor.lifecycle.deleteConfirm')}
            onConfirm={() => run('', 'DELETE')} />
        </HStack>
        {error && <Text color="danger" role="alert" style={{ wordBreak: 'break-all' }}>{error}</Text>}
        {profile.linked_account
          ? <Text fontSize="sm" color="fg.muted">{t('profileEditor.lifecycle.loginIdentifierLine', { username: profile.linked_account.username })}</Text>
          : <AccountCreator base={base} onChange={onChange} />}
      </Stack>
    </Section>
  );
}

// ADR-022: the house creates the professional's login (pseudo + password).
function AccountCreator({ base, onChange }: { base: string; onChange: () => void }) {
  const t = useT();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`${base}/account`, { method: 'POST', body: { username: username.trim(), password } });
      onChange();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Box borderTopWidth="1px" borderColor="border" pt="3">
      <Text fontWeight="semibold" mb="1">{t('profileEditor.accountCreator.heading')}</Text>
      <Text fontSize="sm" color="fg.muted" mb="3">
        {t('profileEditor.accountCreator.body')}
      </Text>
      <HStack align="flex-end" wrap="wrap">
        <Field.Root w={{ base: 'full', md: '48' }}>
          <Field.Label>{t('profileEditor.accountCreator.usernameLabel')}</Field.Label>
          <Input value={username} maxLength={30} autoComplete="off" onChange={(e) => setUsername(e.target.value)} />
        </Field.Root>
        <Field.Root w={{ base: 'full', md: '56' }}>
          <Field.Label>{t('profileEditor.accountCreator.passwordLabel')}</Field.Label>
          <Input value={password} maxLength={128} autoComplete="new-password" placeholder={t('profileEditor.accountCreator.passwordPlaceholder')} onChange={(e) => setPassword(e.target.value)} />
        </Field.Root>
        <Button size="sm" colorPalette="brand" loading={busy} disabled={busy || username.trim().length < 3 || password.length < 12} onClick={submit}>
          {t('profileEditor.accountCreator.createButton')}
        </Button>
      </HStack>
      {error && <Text color="danger" role="alert" mt="2">{error}</Text>}
    </Box>
  );
}

function Loader({ mode, id }: { mode: 'manager' | 'professional'; id?: string }) {
  const base = profileBase(mode, id);
  const q = useQuery({ queryKey: ['profile', mode, id ?? 'me'], queryFn: ({ signal }) => api<Profile>(base, { signal }) });
  return (
    <QueryBlock isPending={q.isPending} isError={q.isError} error={q.error} onRetry={() => q.refetch()}>
      {q.data && <ProfileForm mode={mode} id={id} profile={q.data} />}
    </QueryBlock>
  );
}

export default function ProfileEditor(props: { mode: 'manager' | 'professional'; id?: string }) {
  const t = useT();
  return (
    <Providers>
      <Box>
        <Heading size="lg" mb="4">{props.mode === 'manager' ? t('profileEditor.titleManager') : t('profileEditor.titleProfessional')}</Heading>
        <Loader {...props} />
      </Box>
    </Providers>
  );
}
