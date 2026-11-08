import { HStack, Button, Text } from '@chakra-ui/react';
import { useT } from '../i18n/useT';

export default function Pagination({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (p: number) => void }) {
  const t = useT();
  if (totalPages <= 1) return null;
  return (
    <HStack justify="center" gap="3" mt="6" aria-label={t('pagination.ariaLabel')}>
      <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {t('pagination.previous')}
      </Button>
      <Text fontSize="sm" color="fg.muted" aria-live="polite">
        {t('pagination.pageOf', { page, totalPages })}
      </Text>
      <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
        {t('pagination.next')}
      </Button>
    </HStack>
  );
}
