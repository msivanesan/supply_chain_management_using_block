// src/hooks/useCreateProduct.js
import { useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api';

/**
 * useCreateProduct
 * - Expects FormData (file + metadata fields)
 * - Uses axios to POST multipart/form-data to /api/products/upload
 * - Accepts optional onUploadProgress callback via mutate()
 */
export function useCreateProduct() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({ formData, onUploadProgress } = {}) => {
      // axios accepts onUploadProgress in config
      const res = await api.post('/api/products/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress,
      });
      return res.data;
    },
    onSuccess: (data) => {
      // Invalidate lists so new product appears
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.invalidateQueries({ queryKey: ['myProducts'] });
      // return data for caller
      return data;
    },
  });
}
