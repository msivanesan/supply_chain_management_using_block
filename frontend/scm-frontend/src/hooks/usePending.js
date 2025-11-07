// src/hooks/usePending.js
import { useQuery } from '@tanstack/react-query';
import api from '../api';

export function usePendingForMe() {
  return useQuery({
    queryKey: ['pendingForMe'],
    queryFn: async () => {
      const res = await api.get('/api/products/pending-for-me');
      // backend returns { meta, data }
      return res.data?.data ?? [];
    },
    staleTime: 1000 * 10,
  });
}

export function usePendingOwner() {
  return useQuery({
    queryKey: ['pendingOwner'],
    queryFn: async () => {
      const res = await api.get('/api/products/pending-owner');
      return res.data?.data ?? [];
    },
    staleTime: 1000 * 10,
  });
}
