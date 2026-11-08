import { useState, type FormEvent, type ReactNode } from 'react';
import { Button, Field, Heading, Input, Stack, Text } from '@chakra-ui/react';
import Providers from '../../components/Providers';
import { PageLoader } from '../../components/ui';
import { useSession } from '../../lib/auth/useSession';
import { api } from '../../lib/api/client';
import { describeError } from '../../lib/api/problem';
import { sessionStore, homeOf } from '../../lib/auth/session';
import AuthCard from './AuthCard';
import { useT } from '../../i18n/useT';

function FormCard({ onSubmit, children }: { onSubmit?: (e: FormEvent) => void; children: ReactNode }) {
  return <AuthCard onSubmit={onSubmit}>{children}</AuthCard>;
}

function ChangePasswordInner() {
  const t = useT();
  const { status, user } = useSession();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === 'loading') return <PageLoader />;
  if (status === 'anonymous' || !user) {
    if (typeof window !== 'undefined') window.location.replace('/gerant/login');
    return null;
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (next !== confirm) {
      setError(t('account.changePassword.mismatchError'));
      return;
    }
    setBusy(true);
    try {
      await api('/auth/password', { method: 'PUT', body: { current_password: current, new_password: next } });
      sessionStore.set({ ...sessionStore.get(), user: { ...user, must_change_password: false } });
      window.location.replace(homeOf(user));
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  };

  return (
    <FormCard onSubmit={submit}>
      <Stack gap="5">
        <Heading size={{ base: 'xl', md: '2xl' }}>{t('account.changePassword.heading')}</Heading>
        {user.must_change_password && (
          <Text color="fg.muted">{t('account.changePassword.mustChangeNotice')}</Text>
        )}
        <Field.Root>
          <Field.Label>{t('account.changePassword.currentLabel')}</Field.Label>
          <Input size="lg" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </Field.Root>
        <Field.Root>
          <Field.Label>{t('account.changePassword.newLabel')}</Field.Label>
          <Input size="lg" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required />
          <Field.HelperText>{t('account.changePassword.newHelp')}</Field.HelperText>
        </Field.Root>
        <Field.Root>
          <Field.Label>{t('account.changePassword.confirmLabel')}</Field.Label>
          <Input size="lg" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        </Field.Root>
        {error && <Text color="danger" role="alert">{error}</Text>}
        <Button type="submit" size="lg" colorPalette="brand" loading={busy}>{t('account.changePassword.submit')}</Button>
      </Stack>
    </FormCard>
  );
}

export function ChangePassword() {
  return (
    <Providers>
      <ChangePasswordInner />
    </Providers>
  );
}

function RecoverInner() {
  const t = useT();
  const [username, setUsername] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/auth/password/recover', { method: 'POST', auth: false, body: { username, recovery_code: code, new_password: password } });
      setDone(true);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <FormCard>
        <Stack gap="4">
          <Heading size={{ base: 'xl', md: '2xl' }}>{t('account.recover.doneHeading')}</Heading>
          <Text color="fg.muted">{t('account.recover.doneBody')}</Text>
          <Stack gap="3" direction={{ base: 'column', sm: 'row' }}>
            <Button asChild size="lg" colorPalette="brand" flex="1">
              <a href="/gerant/login">{t('account.recover.loginManager')}</a>
            </Button>
            <Button asChild size="lg" variant="outline" flex="1">
              <a href="/pro/login">{t('account.recover.loginProfessional')}</a>
            </Button>
          </Stack>
        </Stack>
      </FormCard>
    );
  }

  return (
    <FormCard onSubmit={submit}>
      <Stack gap="5">
        <Heading size={{ base: 'xl', md: '2xl' }}>{t('account.recover.heading')}</Heading>
        <Text color="fg.muted">
          {t('account.recover.intro')}
        </Text>
        <Field.Root>
          <Field.Label>{t('account.recover.usernameLabel')}</Field.Label>
          <Input size="lg" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
        </Field.Root>
        <Field.Root>
          <Field.Label>{t('account.recover.codeLabel')}</Field.Label>
          <Input size="lg" value={code} onChange={(e) => setCode(e.target.value)} placeholder={t('account.recover.codePlaceholder')} autoComplete="off" required />
        </Field.Root>
        <Field.Root>
          <Field.Label>{t('account.recover.newPasswordLabel')}</Field.Label>
          <Input size="lg" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required />
          <Field.HelperText>{t('account.recover.newPasswordHelp')}</Field.HelperText>
        </Field.Root>
        {error && <Text color="danger" role="alert">{error}</Text>}
        <Button type="submit" size="lg" colorPalette="brand" loading={busy}>{t('account.recover.submit')}</Button>
      </Stack>
    </FormCard>
  );
}

export function Recover() {
  return (
    <Providers>
      <RecoverInner />
    </Providers>
  );
}
