import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { Center, Spinner } from '@chakra-ui/react';
import { useSession } from '../lib/auth/useSession';
import { homeOf, independentLogin, loginFor, type Role } from '../lib/auth/session';

/**
 * Client-side guard (UX only — the API enforces access, §5.1). Redirects to
 * the login page of the space, or to the password change page when required.
 */
export default function Guard({ role, independent = false, children }: { role: Role; independent?: boolean; children: ReactNode }) {
  const { status, user } = useSession();
  const mustChange = user?.must_change_password ?? false;
  const login = independent ? independentLogin : loginFor[role];
  // Employed and independent professionals share a role but not a space.
  const wrongSpace = !!user && user.role === role && role === 'PROFESSIONAL' && !!user.independent !== independent;
  useEffect(() => {
    if (status === 'anonymous') {
      const next = encodeURIComponent(window.location.pathname);
      window.location.replace(`${login}?next=${next}`);
    } else if (status === 'authenticated' && user && user.role !== role) {
      window.location.replace(login);
    } else if (status === 'authenticated' && mustChange && window.location.pathname !== '/compte/mot-de-passe') {
      window.location.replace('/compte/mot-de-passe');
    } else if (status === 'authenticated' && user && wrongSpace) {
      window.location.replace(homeOf(user));
    }
  }, [status, user, role, mustChange, login, wrongSpace]);

  if (status !== 'authenticated' || !user || user.role !== role || mustChange || wrongSpace) {
    return (
      <Center minH="60vh" role="status" aria-live="polite">
        <Spinner size="lg" color="accent.solid" />
      </Center>
    );
  }
  return <>{children}</>;
}
