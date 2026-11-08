import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { Button, Field, Grid, HStack, Input, NativeSelect, Stack, Text, Textarea, Checkbox } from '@chakra-ui/react';
import Providers from '../../components/Providers';
import { Section } from '../../components/ui';
import { QueryBlock } from '../dashboard/shared';
import { api } from '../../lib/api/client';
import { ApiError, describeError, messageFor } from '../../lib/api/problem';
import { zodResolver } from '../../lib/forms';
import { contactTypes, visibilities, profileLabels } from '../profile/profileApi';
import { useT } from '../../i18n/useT';
import type { components } from '../../lib/api/schema';

type Establishment = components['schemas']['Establishment'];
type Region = components['schemas']['Region'];

const schema = z.object({
  display_name: z.string().trim().min(1, 'required').max(80, 'too_long'),
  legal_name: z.string().trim().max(160, 'too_long'),
  description: z.string().max(5000, 'too_long'),
  region_id: z.string(),
  city_id: z.string(),
  address: z.string().max(300, 'too_long'),
  address_public: z.boolean(),
});
type Values = z.infer<typeof schema>;

interface ContactRow { type: string; value: string; visibility: string; is_verification_phone: boolean }

function Inner({ independent }: { independent: boolean }) {
  const base = independent ? '/professional/me/establishment' : '/manager/establishment';
  const qc = useQueryClient();
  const est = useQuery({ queryKey: ['manager', 'establishment'], queryFn: ({ signal }) => api<Establishment>(base, { signal }) });
  const regions = useQuery({ queryKey: ['regions'], queryFn: ({ signal }) => api<{ items: Region[] }>('/regions', { auth: false, signal }) });
  return (
    <QueryBlock isPending={est.isPending || regions.isPending} isError={est.isError || regions.isError} error={est.error ?? regions.error}
      onRetry={() => { est.refetch(); regions.refetch(); }}>
      {est.data && regions.data && (
        <Form base={base} independent={independent} est={est.data} regions={regions.data.items} onSaved={() => qc.invalidateQueries({ queryKey: ['manager'] })} />
      )}
    </QueryBlock>
  );
}

function Form({ base, independent, est, regions, onSaved }: { base: string; independent: boolean; est: Establishment; regions: Region[]; onSaved: () => void }) {
  const t = useT();
  const [serverError, setServerError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [contacts, setContacts] = useState<ContactRow[]>(() => est.contacts.map((c) => ({ ...c, is_verification_phone: c.is_verification_phone ?? false })));
  const toValues = (e: Establishment): Values => ({
    display_name: e.display_name, legal_name: e.legal_name,
    description: e.description, region_id: e.region?.id ?? '', city_id: e.city?.id ?? '', address: e.address ?? '', address_public: e.address_public,
  });
  const { register, handleSubmit, reset, setError, formState: { errors, isDirty }, watch, setValue } = useForm<Values>({ defaultValues: toValues(est), resolver: zodResolver(schema) });
  useEffect(() => { reset(toValues(est)); setContacts(est.contacts.map((c) => ({ ...c, is_verification_phone: c.is_verification_phone ?? false }))); }, [est]);

  const regionId = watch('region_id');
  // Second level of the tree: French départements (ADR-025).
  const cities = regions.filter((r) => r.kind === 'CITY' && r.parent_id === regionId).sort((a, b) => a.slug.localeCompare(b.slug, 'fr', { numeric: true }));

  const save = handleSubmit(async (v) => {
    setServerError(null);
    setMessage(null);
    try {
      const hours = est.opening_hours;
      await api(base, {
        method: 'PUT',
        body: {
          display_name: v.display_name, legal_name: v.legal_name,
          description: v.description, opening_hours: hours, region_id: v.region_id || null, city_id: v.city_id || null,
          address: v.address || null, address_public: v.address_public,
        },
      });
      await api(`${base}/contacts`, {
        method: 'PUT',
        body: { contacts: contacts.filter((c) => c.value.trim()).map((c) => ({ type: c.type, value: c.value.trim(), visibility: c.visibility, is_verification_phone: c.is_verification_phone })) },
      });
      setMessage(independent ? t('manager.establishmentForm.savedIndependent') : t('manager.establishmentForm.savedManager'));
      onSaved();
    } catch (e) {
      if (e instanceof ApiError) {
        for (const f of e.fields) {
          if (f.field in toValues(est)) setError(f.field as keyof Values, { type: f.code, message: f.code });
        }
      }
      setServerError(describeError(e));
    }
  });

  return (
    <Stack gap="6">
      <form onSubmit={save} noValidate>
        <Stack gap="6">
          <Section title={independent ? t('manager.establishmentForm.identityTitleIndependent') : t('manager.establishmentForm.identityTitleManager')}>
            <Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap="4">
              <Field.Root invalid={!!errors.display_name} required>
                <Field.Label>{independent ? t('manager.establishmentForm.displayNameLabelIndependent') : t('manager.establishmentForm.displayNameLabelManager')}</Field.Label>
                <Input {...register('display_name')} maxLength={80} />
                {errors.display_name && <Field.ErrorText>{messageFor(errors.display_name.message ?? '')}</Field.ErrorText>}
              </Field.Root>
              <Field.Root invalid={!!errors.legal_name}>
                <Field.Label>{independent ? t('manager.establishmentForm.legalNameLabelIndependent') : t('manager.establishmentForm.legalNameLabelManager')}</Field.Label>
                <Input {...register('legal_name')} maxLength={160} />
                <Field.HelperText>{t('manager.establishmentForm.legalNameHelp')}</Field.HelperText>
                {errors.legal_name && <Field.ErrorText>{messageFor(errors.legal_name.message ?? '')}</Field.ErrorText>}
              </Field.Root>
            </Grid>
          </Section>

          <Section title={t('manager.establishmentForm.locationTitle')}>
            {independent && (
              <Text fontSize="sm" color="fg.muted" mb="3">{t('manager.establishmentForm.locationHintIndependent')}</Text>
            )}
            <Grid templateColumns={{ base: '1fr', md: '1fr 1fr 1fr' }} gap="4">
              <Field.Root>
                <Field.Label>{t('manager.establishmentForm.regionLabel')}</Field.Label>
                <NativeSelect.Root><NativeSelect.Field {...register('region_id', { onChange: () => setValue('city_id', '') })}>
                  <option value="">{t('manager.establishmentForm.choosePlaceholder')}</option>
                  {regions.filter((r) => r.kind === 'REGION').sort((a, b) => a.name.localeCompare(b.name, 'fr')).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </NativeSelect.Field></NativeSelect.Root>
              </Field.Root>
              <Field.Root>
                <Field.Label>{t('manager.establishmentForm.cityLabel')}</Field.Label>
                <NativeSelect.Root disabled={!regionId}><NativeSelect.Field {...register('city_id')}>
                  <option value="">{t('manager.establishmentForm.choosePlaceholder')}</option>
                  {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </NativeSelect.Field></NativeSelect.Root>
              </Field.Root>
              <Field.Root>
                <Field.Label>{t('manager.establishmentForm.addressLabel')}</Field.Label>
                <Input {...register('address')} maxLength={300} />
              </Field.Root>
            </Grid>
            <Checkbox.Root mt="3" checked={watch('address_public')} onCheckedChange={(d) => setValue('address_public', d.checked === true, { shouldDirty: true })}>
              <Checkbox.HiddenInput />
              <Checkbox.Control />
              <Checkbox.Label>{t('manager.establishmentForm.addressPublicLabel')}</Checkbox.Label>
            </Checkbox.Root>
          </Section>

          {/* An independent writes her presentation and contacts on her profile. */}
          {!independent && <Section title={t('manager.establishmentForm.presentationTitle')}>
            <Field.Root>
              <Field.Label>{t('manager.establishmentForm.descriptionLabel')}</Field.Label>
              <Textarea rows={5} {...register('description')} maxLength={5000} />
            </Field.Root>
          </Section>}

          {!independent && <Section title={t('manager.establishmentForm.contactsTitle')}>
            <Stack gap="3">
              <Text fontSize="sm" color="fg.muted">
                {t('manager.establishmentForm.contactsHint')}
              </Text>
              {contacts.map((c, i) => (
                <HStack key={i} align="flex-end" wrap="wrap">
                  <Field.Root w="40">
                    <Field.Label>{t('manager.establishmentForm.contactTypeLabel')}</Field.Label>
                    <NativeSelect.Root><NativeSelect.Field value={c.type} onChange={(e) => setContacts(contacts.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)))}>
                      {contactTypes.map((ct) => <option key={ct} value={ct}>{profileLabels.contactType[ct]}</option>)}
                    </NativeSelect.Field></NativeSelect.Root>
                  </Field.Root>
                  <Field.Root w={{ base: 'full', md: '60' }}>
                    <Field.Label>{t('manager.establishmentForm.contactValueLabel')}</Field.Label>
                    <Input value={c.value} onChange={(e) => setContacts(contacts.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
                  </Field.Root>
                  <Field.Root w="44">
                    <Field.Label>{t('manager.establishmentForm.contactVisibilityLabel')}</Field.Label>
                    <NativeSelect.Root><NativeSelect.Field value={c.visibility} onChange={(e) => setContacts(contacts.map((x, j) => (j === i ? { ...x, visibility: e.target.value } : x)))}>
                      {visibilities.map((v) => <option key={v} value={v}>{profileLabels.visibility[v]}</option>)}
                    </NativeSelect.Field></NativeSelect.Root>
                  </Field.Root>
                  <Checkbox.Root checked={c.is_verification_phone} disabled={c.type !== 'PHONE'} onCheckedChange={(d) => setContacts(contacts.map((x, j) => (j === i ? { ...x, is_verification_phone: d.checked === true, visibility: 'HIDDEN' } : x)))}>
                    <Checkbox.HiddenInput />
                    <Checkbox.Control />
                    <Checkbox.Label>{t('manager.establishmentForm.verificationPhoneLabel')}</Checkbox.Label>
                  </Checkbox.Root>
                  <Button size="sm" variant="ghost" onClick={() => setContacts(contacts.filter((_, j) => j !== i))}>{t('manager.establishmentForm.removeContact')}</Button>
                </HStack>
              ))}
              <HStack>
                <Button size="sm" variant="outline" onClick={() => setContacts([...contacts, { type: 'PHONE', value: '', visibility: 'PUBLIC', is_verification_phone: false }])}>{t('manager.establishmentForm.addContact')}</Button>
              </HStack>
            </Stack>
          </Section>}

          <HStack gap="3" wrap="wrap">
            <Button type="submit" colorPalette="brand" disabled={!isDirty && contacts.length === est.contacts.length}>{t('manager.establishmentForm.save')}</Button>
          </HStack>
          {message && <Text color="success" role="status">{message}</Text>}
          {serverError && <Text color="danger" role="alert">{serverError}</Text>}
        </Stack>
      </form>
    </Stack>
  );
}

export default function EstablishmentForm({ independent = false }: { independent?: boolean }) {
  return (
    <Providers>
      <Inner independent={independent} />
    </Providers>
  );
}
