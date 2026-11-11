import { useQuery } from '@tanstack/react-query';
import { api } from './api/client';

export interface CommuneCount {
  insee_code: string;
  name: string;
  departement_slug: string;
  count: number;
}

interface Locations {
  departements: { slug: string; count: number }[];
  communes: CommuneCount[];
}

/** Published profiles per département (by slug) and per commune (GET /locations). */
export function useLocationCounts() {
  const q = useQuery({
    queryKey: ['locations'],
    queryFn: ({ signal }) => api<Locations>('/locations', { auth: false, signal }),
    staleTime: 300_000,
  });
  const byDepartement = new Map((q.data?.departements ?? []).map((d) => [d.slug, d.count]));
  const byCommune = new Map((q.data?.communes ?? []).map((c) => [c.insee_code, c]));
  return { communes: q.data?.communes ?? [], byDepartement, byCommune, loaded: q.isSuccess };
}

/** " (3)" once the counts are loaded, nothing before. */
export const countSuffix = (n: number | undefined, loaded: boolean) => (loaded ? ` (${n ?? 0})` : '');
