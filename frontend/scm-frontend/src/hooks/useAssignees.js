// src/hooks/useAssignees.js (resilient + debug)
import { useQuery } from '@tanstack/react-query';
import api from '../api';

async function fetchAssignees({ q = '', role = '', page = 1, limit = 50 } = {}) {
  // We'll try two kinds of calls:
  // 1) call without any params (some backends return full list if no params)
  // 2) call with params (page/limit)
  // Also try both endpoint names if one returns empty/error.
  const endpoints = ['/api/users/assignees', '/api/users/assignable'];
  let lastErr = null;

  for (const ep of endpoints) {
    // try no-params first
    try {
      console.log('[assignees] trying', ep, 'with no params');
      const res = await api.get(ep);
      console.log('[assignees] response (no params) from', ep, res);
      const arr = extractArrayFromResponse(res);
      if (arr && arr.length) return arr;
      // if empty array returned, still return it (server intentionally empty)
      if (Array.isArray(arr) && arr.length === 0) {
        console.warn('[assignees] server returned empty array for', ep);
        return arr;
      }
    } catch (err) {
      lastErr = err;
      console.warn('[assignees] no-param call failed for', ep, err?.response?.status, err?.message);
    }

    // try with params
    try {
      const params = { page, limit };
      if (q) params.q = q;
      if (role) params.role = role;
      console.log('[assignees] trying', ep, 'with params', params);
      const res = await api.get(ep, { params });
      console.log('[assignees] response (with params) from', ep, res);
      const arr = extractArrayFromResponse(res);
      if (arr && arr.length) return arr;
      if (Array.isArray(arr) && arr.length === 0) {
        console.warn('[assignees] server returned empty array for', ep, 'with params', params);
        return arr;
      }
    } catch (err) {
      lastErr = err;
      console.warn('[assignees] param call failed for', ep, err?.response?.status, err?.message);
    }
  }

  // nothing returned a valid array: throw the last error so useQuery shows isError
  throw lastErr ?? new Error('Failed to fetch assignees');
}

function extractArrayFromResponse(res) {
  if (!res) return [];
  const body = res.data;
  // common shapes:
  if (Array.isArray(body)) return body;
  if (Array.isArray(body.data)) return body.data;
  if (Array.isArray(body.list)) return body.list;
  if (Array.isArray(body.users)) return body.users;

  // sometimes nested: { meta: {...}, data: [...] }
  if (body && typeof body === 'object') {
    for (const val of Object.values(body)) {
      if (Array.isArray(val)) {
        return val;
      }
    }
  }
  return [];
}

export function useAssignees(opts = {}) {
  const { q = '', role = '', page = 1, limit = 50 } = opts;
  return useQuery({
    queryKey: ['assignees', { q, role, page, limit }],
    queryFn: () => fetchAssignees({ q, role, page, limit }),
    keepPreviousData: true,
    staleTime: 1000 * 20,
    retry: 0,
  });
}
