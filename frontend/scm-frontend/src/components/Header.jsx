// src/components/Header.jsx
import React from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useWhoami } from "../hooks/useAuth";
import api from "../api";
import { useQueryClient } from "@tanstack/react-query";

/**
 * Header:
 * - Shows user info when whoami is present
 * - Shows Login/Register while not authenticated
 * - Avoids flicker by using cached localStorage fallback until whoami finishes
 * - On logout: clears whoami cache, removes local fallback and navigates to /login
 */
export default function Header() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  // useWhoami must return { data, isLoading, isError, refetch } or similar
  const { data: whoami, isLoading, isError } = useWhoami();

  // Normalize user shape: support { user: {...} } or flat user object
  const remoteUser = whoami?.user || (whoami?.username && whoami) || null;

  // Local cached fallback so we don't flash login on route changes while whoami fetches
  // If you'd rather not use localStorage, you can remove this.
  const cached = React.useMemo(() => {
    try {
      const raw = localStorage.getItem("authUser");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, [location.key]); // recompute on route change (optional)

  // Decide effective user to show immediately:
  // - Prefer remoteUser (fresh)
  // - Fallback to cached if remoteUser is null and whoami is still loading
  const user = remoteUser ?? (isLoading ? cached : null);

  // Persist user to local storage whenever we get it (so next route loads fast)
  React.useEffect(() => {
    try {
      if (remoteUser?.username) {
        localStorage.setItem("authUser", JSON.stringify(remoteUser));
      } else if (!remoteUser) {
        // If remoteUser is explicitly null, remove cached user
        localStorage.removeItem("authUser");
      }
    } catch {}
  }, [remoteUser]);

  const handleLogout = async () => {
    try {
      // Try to logout at server (destroy cookie/session)
      await api.post("/api/auth/logout");
    } catch (err) {
      // Don't block on server failure — still clear client state
      console.warn("Logout request failed:", err?.message ?? err);
    }

    // Immediately clear client auth and related caches so UI updates instantly
    try {
      queryClient.setQueryData(["whoami"], null);
      queryClient.removeQueries(["whoami"]);
      // Invalidate or remove queries that contain user-specific data
      queryClient.removeQueries(["myProducts"]);
      queryClient.removeQueries(["pendingForMe"]);
      queryClient.removeQueries(["pendingOwner"]);
      queryClient.removeQueries(["products"]);
    } catch (err) {
      console.warn("Failed to clear query cache:", err);
    }

    try {
      localStorage.removeItem("authUser");
    } catch {}

    // Redirect to login page
    navigate("/login", { replace: true });
  };

  // Render logic:
  // - while initial whoami request is in flight and we have no cached local user, show a small skeleton
  // - otherwise show user UI or login/register
  const showingSkeleton = isLoading && !cached;

  return (
    <nav className="navbar navbar-expand-lg navbar-dark bg-dark px-3 shadow-sm">
      <div className="container-fluid">
        <Link className="navbar-brand fw-bold" to="/">
          SCM dApp
        </Link>

        {/* Hamburger toggle */}
        <button
          className="navbar-toggler"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#navbarNav"
          aria-controls="navbarNav"
          aria-expanded="false"
          aria-label="Toggle navigation"
        >
          <span className="navbar-toggler-icon"></span>
        </button>

        <div className="collapse navbar-collapse" id="navbarNav">
          {/* Left nav: only visible to logged-in users */}
          <ul className="navbar-nav me-auto">
            {user ? (
              <>
                <li className="nav-item">
                  <Link className="nav-link" to="/products">
                    Products
                  </Link>
                </li>
                <li className="nav-item">
                  <Link className="nav-link" to="/my">
                    My Products
                  </Link>
                </li>
                <li className="nav-item">
                  <Link className="nav-link" to="/pending">
                    Pending
                  </Link>
                </li>
              </>
            ) : null}
          </ul>

          {/* Right nav */}
          <ul className="navbar-nav ms-auto">
            <li className="nav-item"><Link className="nav-link" to="/history">History</Link></li>
            {showingSkeleton ? (
              <li className="nav-item d-flex align-items-center me-3">
                <div className="spinner-border spinner-border-sm text-light" role="status" aria-hidden="true"></div>
                <small className="text-white ms-2">Checking session…</small>
              </li>
            ) : user ? (
              <>
                <li className="nav-item d-flex align-items-center me-3 text-white small">
                  👋 Hello, <strong className="ms-1">{user.username}</strong>
                </li>
                <li className="nav-item">
                  <button className="btn btn-outline-light btn-sm" onClick={handleLogout}>
                    Logout
                  </button>
                </li>
              </>
            ) : (
              <>
                <li className="nav-item">
                  <Link className="nav-link" to="/login">
                    Login
                  </Link>
                </li>
                <li className="nav-item">
                  <Link className="nav-link" to="/register">
                    Register
                  </Link>
                </li>
              </>
            )}
          </ul>
        </div>
      </div>
    </nav>
  );
}
