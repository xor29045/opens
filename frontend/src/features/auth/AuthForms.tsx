import { useState, type FormEvent } from 'react';
import { Alert, Button, chakra, Field, Input, Stack, Text, Heading } from '@chakra-ui/react';
import Providers from '../../components/Providers';
import AuthCard from './AuthCard';
import RecoveryCodesDialog from './RecoveryCodesDialog';
import { api } from '../../lib/api/client';
import { ApiError, describeError } from '../../lib/api/problem';
import { sessionStore, homeOf, type Role, type SessionUser } from '../../lib/auth/session';
import { useSession } from '../../lib/auth/useSession';
import { useT } from '../../i18n/useT';

export type AuthMode = 'login' | 'register';
// No client accounts (ADR-023). "independent" = self-employed professional (ADR-028).
type Kind = 'manager' | 'professional' | 'independent' | 'admin';

interface Props {
  kind: Kind;
  mode: AuthMode;
  next?: string | null;
}

interface AuthResponse {
  access_token: string;
  expires_at: string;
  user: SessionUser;
  recovery_codes?: string[];
}

const titleKeys: Record<Kind, Record<AuthMode, string>> = {
  manager: { login: 'auth.titles.managerLogin', register: 'auth.titles.managerRegister' },
  // Employed professionals do not self-register: their house creates their login (ADR-022).
  professional: { login: 'auth.titles.professionalLogin', register: '' },
  independent: { login: 'auth.titles.independentLogin', register: 'auth.titles.independentRegister' },
  admin: { login: 'auth.titles.adminLogin', register: '' },
};

// An independent is a PROFESSIONAL on the backend.
const roleOf: Record<Kind, Role> = {
  manager: 'MANAGER',
  professional: 'PROFESSIONAL',
  independent: 'PROFESSIONAL',
  admin: 'ADMIN',
};

const registerPath: Partial<Record<Kind, string>> = {
  manager: '/auth/register/manager',
  independent: '/auth/register/independent',
};

function safeNext(next: string | null | undefined): string | null {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null;
}

// Link with a comfortable touch target on mobile.
function AuthLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <chakra.a href={href} display="inline-block" py={{ base: 2, md: 1 }} textDecoration="underline" textUnderlineOffset="3px">
      {children}
    </chakra.a>
  );
}

function AuthInner({ kind, mode, next }: Props) {
  const t = useT();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [codes, setCodes] = useState<string[] | null>(null);
  // Set when a professional run by a house tries the independent pages.
  const [houseManaged, setHouseManaged] = useState(false);
  const session = useSession();

  const isPro = kind === 'professional';
  const isIndependent = kind === 'independent';
  const isRegister = mode === 'register' && (kind === 'manager' || isIndependent);

  const finish = (res: AuthResponse) => {
    sessionStore.set({ token: res.access_token, user: res.user, expiresAt: res.expires_at });
    if (res.recovery_codes?.length) {
      setCodes(res.recovery_codes);
      return;
    }
    if (res.user.must_change_password) {
      window.location.replace('/compte/mot-de-passe');
      return;
    }
    const role = res.user.role;
    if (!isRegister && kind !== 'admin' && role !== roleOf[kind]) {
      // Logged in with another kind of account: send it to its own space.
      window.location.replace(homeOf(res.user));
      return;
    }
    window.location.replace(safeNext(next) ?? homeOf(res.user));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      let res: AuthResponse;
      if (isRegister) {
        res = await api<AuthResponse>(registerPath[kind]!, { method: 'POST', auth: false, body: { username, password } });
      } else {
        res = await api<AuthResponse>(kind === 'admin' ? '/auth/admin/login' : '/auth/login', {
          method: 'POST', body: isIndependent ? { username, password, space: 'independent' } : { username, password }, auth: false,
        });
      }
      finish(res);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'house_managed_account') {
        setHouseManaged(true);
        return;
      }
      if (err instanceof ApiError) {
        const fe: Record<string, string> = {};
        for (const f of err.fields) fe[f.field] = describeError(new ApiError({ type: '', title: '', status: 422, errors: [f] }));
        setFieldErrors(fe);
      }
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  if (codes) {
    return <AuthCard as="div"><RecoveryCodesDialog codes={codes} role={roleOf[kind]} next={safeNext(next)} /></AuthCard>;
  }

  const title = t(titleKeys[kind][mode]);

  const signedInAsHousePro = isIndependent && session.user?.role === 'PROFESSIONAL' && !session.user.independent;
  if (houseManaged || signedInAsHousePro) {
    return (
      <AuthCard as="div" aria-labelledby="auth-title">
        <Stack gap={{ base: 4, md: 6 }}>
          <Heading id="auth-title" size={{ base: 'lg', md: 'xl' }}>{title}</Heading>
          <Alert.Root status="warning" role="alert"><Alert.Content>{t('auth.houseManagedNotice')}</Alert.Content></Alert.Root>
          <Button asChild colorPalette="brand" size={{ base: 'lg', md: 'md' }} w="full">
            <a href={signedInAsHousePro ? '/pro/dashboard' : '/pro/login'}>
              {signedInAsHousePro ? t('auth.houseManagedGoToSpace') : t('auth.houseManagedGoToLogin')}
            </a>
          </Button>
        </Stack>
      </AuthCard>
    );
  }

  return (
    <AuthCard onSubmit={submit} aria-labelledby="auth-title">
      <Stack gap={{ base: 4, md: 6 }}>
        <Heading id="auth-title" size={{ base: 'lg', md: 'xl' }}>{title}</Heading>

        {kind === 'admin' && (
          <Alert.Root status="warning"><Alert.Content>{t('auth.adminNotice')}</Alert.Content></Alert.Root>
        )}
        {isPro && (
          <Text color="fg.muted" fontSize={{ base: 'sm', md: 'md' }}>{t('auth.proHint')}</Text>
        )}
        {isIndependent && isRegister && (
          <Text color="fg.muted" fontSize={{ base: 'sm', md: 'md' }}>{t('auth.independentRegisterHint')}</Text>
        )}
        {isIndependent && !isRegister && (
          <Text color="fg.muted" fontSize={{ base: 'sm', md: 'md' }}>{t('auth.independentLoginHint')}</Text>
        )}

        <Field.Root invalid={!!fieldErrors.username}>
          <Field.Label>{t('auth.usernameLabel')}</Field.Label>
          <Input
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            size={{ base: 'lg', md: 'md' }}
            fontSize="16px"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          {fieldErrors.username
            ? <Field.ErrorText>{fieldErrors.username}</Field.ErrorText>
            : isRegister && (
                <Field.HelperText>
                  {t('auth.usernameHelp')}
                  {isIndependent && t('auth.usernameHelpIndependentSuffix')}
                </Field.HelperText>
              )}
        </Field.Root>

        <Field.Root invalid={!!fieldErrors.password}>
          <Field.Label>{t('auth.passwordLabel')}</Field.Label>
          <Input
            type="password"
            name="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            size={{ base: 'lg', md: 'md' }}
            fontSize="16px"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {fieldErrors.password
            ? <Field.ErrorText>{fieldErrors.password}</Field.ErrorText>
            : isRegister && <Field.HelperText>{t('auth.passwordHelpRegister')}</Field.HelperText>}
        </Field.Root>

        {error && <Text color="danger" role="alert">{error}</Text>}

        <Button
          type="submit"
          colorPalette="brand"
          size={{ base: 'lg', md: 'md' }}
          w="full"
          loading={busy}
          disabled={busy}
        >
          {isRegister ? (isIndependent ? t('auth.submitRegisterIndependent') : t('auth.submitRegister')) : t('auth.submitLogin')}
        </Button>

        {!isRegister && kind !== 'admin' && (
          <Stack gap={{ base: 1, md: 0 }} fontSize="sm">
            <AuthLink href="/compte/recuperation">{t('auth.forgotPassword')}</AuthLink>
            {kind === 'manager' && <AuthLink href="/gerant/register">{t('auth.registerEstablishment')}</AuthLink>}
            {(isIndependent || isPro) && <AuthLink href="/independant/register">{t('auth.registerIndependentLink')}</AuthLink>}
          </Stack>
        )}
        {isRegister && (
          <Text fontSize="sm" color="fg.muted">
            {t('auth.alreadyAccount')}{' '}
            <AuthLink href={isIndependent ? '/independant/login' : '/gerant/login'}>{t('auth.loginLink')}</AuthLink>
          </Text>
        )}
      </Stack>
    </AuthCard>
  );
}

export default function AuthForms(props: Props) {
  return (
    <Providers>
      <AuthInner {...props} />
    </Providers>
  );
}
