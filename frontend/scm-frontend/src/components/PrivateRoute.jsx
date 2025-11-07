// src/components/PrivateRoute.jsx
import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useWhoami } from '../hooks/useAuth'; // your whoami hook that returns { data, isLoading, isError }
import { useAuthStore } from '../store/authStore';

/**
 * PrivateRoute (children-based)
 *
 * Behavior:
 * - If whoami fetch is still loading → show spinner (don't redirect)
 * - When fetch finishes:
 *    - if user found -> ensure store is populated and render children
 *    - if no user -> redirect to /login
 *
 * Note: this expects your login flow to also populate useAuthStore when user logs in.
 */
export default function PrivateRoute({ children }) {
  const location = useLocation();
  const { data: fetchedUser, isLoading, isError } = useWhoami(); // important: allow it to run
  const whoami = useAuthStore((s) => s.whoami);
  const setWhoami = useAuthStore((s) => s.setWhoami);

  // Sync fetched whoami into Zustand store (so header and other components update)
  useEffect(() => {
    if (fetchedUser) {
      // store shape: your store may expect the full object, adapt if necessary
      setWhoami(fetchedUser);
    } else if (!isLoading && !fetchedUser) {
      // If fetch completed and there is no user, clear store
      setWhoami(null);
    }
  }, [fetchedUser, isLoading, setWhoami]);

  // While verifying session, show spinner (avoid false redirect)
  if (isLoading) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border" role="status" />
        <div className="mt-2 text-muted">Checking session...</div>
      </div>
    );
  }

  // If fetch errored (network/CORS) and store has a user, allow; else redirect
  if (isError && !whoami) {
    // optionally you could show an error UI instead of redirecting
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // If we have a user (either from store or fetched), allow children
  if (whoami || fetchedUser) {
    return children;
  }

  // No user -> redirect to login
  return <Navigate to="/login" state={{ from: location }} replace />;
}
