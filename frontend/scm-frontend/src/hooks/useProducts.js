// src/hooks/useProducts.js
import { useQuery } from '@tanstack/react-query';
import api from '../api';

export function useProducts({ page = 1, limit = 20, q = '', owner, pending, role, sort } = {}) {
  return useQuery({
    queryKey: ['products', { page, limit, q, owner, pending, role, sort }],
    queryFn: async () => {
      const params = { page, limit };
      if (q) params.q = q;
      if (owner) params.owner = owner;
      if (pending !== undefined) params.pending = pending;
      if (role) params.role = role;
      if (sort) params.sort = sort;
      const res = await api.get('/api/products', { params });
      return res.data;
    },
    keepPreviousData: true,
  });
}
