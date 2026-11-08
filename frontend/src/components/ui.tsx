import type { ReactNode } from 'react';
import { Badge, Box, Button, Center, Heading, HStack, Spinner, Stack, Text } from '@chakra-ui/react';
import { useT } from '../i18n/useT';

export function PageLoader({ label }: { label?: string }) {
  const t = useT();
  return (
    <Center minH="40vh" role="status" aria-live="polite">
      <HStack>
        <Spinner color="accent.solid" />
        <Text color="fg.muted">{label ?? t('common.loading')}</Text>
      </HStack>
    </Center>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <Stack align="center" gap="3" py="12" textAlign="center">
      <Heading size="md">{title}</Heading>
      {children && <Text color="fg.muted">{children}</Text>}
    </Stack>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const t = useT();
  return (
    <Stack role="alert" gap="3" py="8" align="flex-start" borderWidth="1px" borderColor="danger" borderRadius="md" p="4">
      <Text color="danger">{message}</Text>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          {t('errors.retry')}
        </Button>
      )}
    </Stack>
  );
}

const statusColors: Record<string, string> = {
  PENDING: 'orange', DRAFT: 'gray',
  ACTIVE: 'green', ARCHIVED: 'gray',
  SUSPENDED: 'red', DELETED: 'red', PAST_DUE: 'orange', CANCELED: 'gray', INCOMPLETE: 'orange', TRIALING: 'blue',
  PAID: 'green', PARTIAL: 'orange', FAILED: 'red', EXPIRED: 'gray', REFUNDED: 'purple', PENDING_PAYMENT: 'orange',
};

// Keys with a translation under `statusLabels.*` (see fr.json and friends);
// anything else falls back to the raw status code, same as before i18n.
const knownStatusLabels = new Set([
  'PENDING', 'DRAFT', 'ACTIVE', 'ARCHIVED', 'SUSPENDED', 'DELETED', 'PAST_DUE', 'CANCELED',
  'INCOMPLETE', 'TRIALING', 'PAID', 'PARTIAL', 'FAILED', 'EXPIRED', 'REFUNDED',
]);

export function StatusBadge({ value }: { value: string }) {
  const t = useT();
  const label = knownStatusLabels.has(value) ? t(`statusLabels.${value}`) : value;
  return (
    <Badge colorPalette={statusColors[value] ?? 'gray'} variant="subtle" borderRadius="md">
      {label}
    </Badge>
  );
}

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Box as="section" borderWidth="1px" borderColor="border" borderRadius="lg" p="5" bg="bg">
      <HStack justify="space-between" mb="4">
        <Heading size="md">{title}</Heading>
        {action}
      </HStack>
      {children}
    </Box>
  );
}
