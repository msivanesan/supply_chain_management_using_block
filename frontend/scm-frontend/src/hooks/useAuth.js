// src/hooks/useAuth.js
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../api';
import { useAuthStore } from '../store/authStore';

/**
 * Normalizes server whoami payloads into a simple user object.
 * Handles shapes like:
 *  - { ok: true, user: { ... } }
 *  - { user: { ... } }
 *  - { username: 'x', ... }
 */
function normalizeUser(payload) {
  if (!payload) return null;
  // case: { ok: true, user: {...} }
  if (payload.user) return payload.user;
  // case: { data: { user: {...} } }
  if (payload.data && payload.data.user) return payload.data.user;
  // case: direct user fields
  if (payload.username || payload.name || payload.email) return payload;
  return null;
}

export function useWhoami(options = {}) {
  const setWhoami = useAuthStore((s) => s.setWhoami);

  return useQuery({
    queryKey: ['whoami'],
    queryFn: async () => {
      const res = await api.get('/api/test/whoami');
      return res.data;
    },
    retry: false,
    onSuccess: (data) => {
      // normalize and store
      const user = normalizeUser(data);
      // If name exists but not username, copy it to username for display
      const final = user && !user.username && user.name ? { ...user, username: user.name } : user;
      console.debug('[useWhoami] normalized user:', final);
      setWhoami(final);
    },
    onError: () => {
      setWhoami(null);
    },
    ...options,
  });
}

export function useLogin() {
  const qc = useQueryClient();
  const setWhoami = useAuthStore((s) => s.setWhoami);

  return useMutation({
    mutationFn: async (credentials) => {
      // login endpoint should set session cookie
      await api.post('/api/auth/login', credentials);
      // then fetch whoami
      const whoamiResp = await api.get('/api/test/whoami');
      return whoamiResp.data;
    },
    onSuccess: (data) => {
      const user = normalizeUser(data);
      const final = user && !user.username && user.name ? { ...user, username: user.name } : user;
      console.debug('[useLogin] normalized whoami after login:', final);
      setWhoami(final);
      qc.setQueryData(['whoami'], final);
    },
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const res = await api.post('/api/auth/register', payload);
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['whoami'] });
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  const clear = useAuthStore((s) => s.clear);
  return useMutation({
    mutationFn: async () => {
      await api.post('/api/auth/logout');
    },
    onSuccess: () => {
      clear();
      qc.removeQueries();
    },
  });
}
