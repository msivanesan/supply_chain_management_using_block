import { useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api';

export function useConfirmReceive() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (productId) => {
      const res = await api.post('/api/products/confirm', { productId });
      return res.data;
    },
    onSuccess: () => {
      // Refresh product list and product detail
      queryClient.invalidateQueries(['products']);
      queryClient.invalidateQueries(['product']);
      alert('✅ Product received successfully!');
    },
    onError: (err) => {
      console.error(err);
      alert('❌ Failed to confirm receipt.');
    },
  });
}
