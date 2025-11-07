// src/hooks/useProduct.js
import { useQuery } from '@tanstack/react-query';
import api from '../api';

export function useProduct(id) {
  return useQuery({
    queryKey: ['product', id],
    queryFn: async () => {
      const res = await api.get(`/api/products/by-id/${id}`);
      // API returns: { product: { ... } }
      return res.data.product;
    },
    enabled: !!id,
  });
}
