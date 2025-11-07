// src/hooks/useWhoami.js
import { useQuery } from '@tanstack/react-query';
import api from '../api';

export function useWhoami() {
  return useQuery({
    queryKey: ['whoami'],
    queryFn: async () => {
      const endpoints = [ '/api/test/whoami', '/api/auth/session'];
      for (const ep of endpoints) {
        try {
          const res = await api.get(ep);
          if (res?.data) {
            if (res.data?.user) return res.data.user;
            if (res.data?.username || res.data?.walletAddress) return res.data;
            // some backends return { ok: true, user: {...} }
            if (res.data?.ok && res.data?.user) return res.data.user;
          }
        } catch (err) {
          if (err?.response?.status === 401) continue;
          throw err;
        }
      }
      return null;
    },
    staleTime: 1000 * 60 * 2,
    cacheTime: 1000 * 60 * 5,
    retry: 0,
  });
}
