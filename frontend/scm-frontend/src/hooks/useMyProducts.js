// src/hooks/useMyProducts.js
import { useQuery } from '@tanstack/react-query';
import api from '../api';

/**
 * useMyProducts
 * Fetches /api/products/my and normalizes to an array of products.
 */
export function useMyProducts() {
  return useQuery({
    queryKey: ['myProducts'],
    queryFn: async () => {
      const res = await api.get('/api/products/my');
      // normalize possible shapes
      if (Array.isArray(res.data)) return res.data;
      if (Array.isArray(res.data?.data)) return res.data.data;
      return res.data?.data ?? res.data ?? [];
    },
    staleTime: 1000 * 30,
    refetchOnWindowFocus: false,
  });
}
