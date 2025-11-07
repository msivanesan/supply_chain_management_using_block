// src/components/AssignModal.jsx
import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAssignees } from "../hooks/useAssignees";
import { useWhoami } from "../hooks/useAuth";
import api from "../api";

export default function AssignModal({ productId, onClose }) {
  const { data: whoami } = useWhoami();
  const currentWallet =
    (whoami?.walletAddress ||
      whoami?.user?.walletAddress ||
      whoami?.user?.wallet ||
      "").toLowerCase();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [page, setPage] = useState(1);
  const limit = 50;

  const { data, isLoading, isError, error, refetch } = useAssignees({
    page,
    limit,
  });

  // Normalize API response shape
  const allUsers = useMemo(() => {
    if (!data) return [];
    if (Array.isArray(data)) return data;
    if (Array.isArray(data.list)) return data.list;
    if (Array.isArray(data.data)) return data.data;
    if (Array.isArray(data.users)) return data.users;
    for (const v of Object.values(data)) if (Array.isArray(v)) return v;
    return [];
  }, [data]);

  // 🔹 Remove current user
  const filteredUsers = useMemo(() => {
    return allUsers.filter(
      (u) => u.walletAddress?.toLowerCase() !== currentWallet
    );
  }, [allUsers, currentWallet]);

  // 🔹 Role filter (All / Distributor / Retailer)
  const roleFiltered = useMemo(() => {
    if (roleFilter === "all") return filteredUsers;
    return filteredUsers.filter(
      (u) => (u.role || "").toLowerCase() === roleFilter
    );
  }, [filteredUsers, roleFilter]);

  // 🔹 Search filter (username or role)
  const visibleUsers = useMemo(() => {
    const q = search.toLowerCase();
    if (!q) return roleFiltered;
    return roleFiltered.filter(
      (u) =>
        (u.username || "").toLowerCase().includes(q) ||
        (u.role || "").toLowerCase().includes(q)
    );
  }, [roleFiltered, search]);

  const totalCount = useMemo(() => {
    if (!data) return visibleUsers.length;
    if (!Array.isArray(data) && data.meta?.total) return data.meta.total;
    return visibleUsers.length;
  }, [data, visibleUsers]);

  const [selected, setSelected] = useState("");
  const [errorMsg, setErrorMsg] = useState(null);
  const qc = useQueryClient();

  const assignMutation = useMutation({
    mutationFn: async () => {
      if (!selected) throw new Error("Select a user first");
      const res = await api.post("/api/products/assign", {
        productId,
        to: selected,
      });
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["product"] });
      window.alert("✅ Product assigned successfully!");
      onClose?.();
    },
    onError: (err) => {
      console.error(err);
      setErrorMsg(err?.response?.data?.message || "❌ Failed to assign product.");
    },
  });

  // Refresh when filters or page change
  useEffect(() => {
    refetch();
  }, [page, roleFilter]);

  const loadMore = () => {
    if (totalCount > visibleUsers.length) setPage((p) => p + 1);
  };

  return (
    <div className="modal show d-block" tabIndex="-1" style={{ background: "rgba(0,0,0,0.4)" }}>
      <div className="modal-dialog modal-lg">
        <div className="modal-content">
          {/* Header */}
          <div className="modal-header">
            <h5 className="modal-title">Assign Product</h5>
            <button className="btn-close" onClick={onClose}></button>
          </div>

          {/* Body */}
          <div className="modal-body">
            {/* Filter controls */}
            <div className="row g-2 mb-3">
              <div className="col-7">
                <input
                  className="form-control"
                  placeholder="Search by username or role..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="col-3">
                <select
                  className="form-select"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                >
                  <option value="all">All</option>
                  <option value="distributor">Distributors</option>
                  <option value="retailer">Retailers</option>
                </select>
              </div>
              <div className="col-2 d-flex justify-content-end">
                <button
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => {
                    setSearch("");
                    setRoleFilter("all");
                  }}
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Loading/Error */}
            {isLoading && <div className="text-center text-muted">Loading users...</div>}
            {isError && (
              <div className="alert alert-danger">
                Failed to load users.<br />
                <small className="text-muted">{error?.message}</small>
              </div>
            )}

            {/* No users */}
            {!isLoading && visibleUsers.length === 0 && (
              <div className="text-center text-muted">No users found.</div>
            )}

            {/* User list */}
            {!isLoading && visibleUsers.length > 0 && (
              <div className="list-group mb-2" style={{ maxHeight: 320, overflowY: "auto" }}>
                {visibleUsers.map((u) => (
                  <label
                    key={u._id || u.walletAddress}
                    className={`list-group-item d-flex justify-content-between align-items-center ${
                      selected === u.walletAddress ? "active" : ""
                    }`}
                    style={{ cursor: "pointer" }}
                  >
                    <div>
                      <strong>{u.username}</strong>{" "}
                      <small className="text-muted">({u.role})</small>
                    </div>
                    <input
                      type="radio"
                      name="assignee"
                      value={u.walletAddress}
                      checked={selected === u.walletAddress}
                      onChange={() => setSelected(u.walletAddress)}
                    />
                  </label>
                ))}
              </div>
            )}

            {/* Pagination info */}
            <div className="d-flex justify-content-between align-items-center">
              <small className="text-muted">
                Showing {visibleUsers.length} of {totalCount}
              </small>
              {totalCount > visibleUsers.length && (
                <button className="btn btn-sm btn-outline-secondary" onClick={loadMore}>
                  Load more
                </button>
              )}
            </div>

            {errorMsg && <div className="alert alert-danger mt-3">{errorMsg}</div>}
          </div>

          {/* Footer */}
          <div className="modal-footer">
            <button className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              className="btn btn-primary"
              disabled={!selected || assignMutation.isPending}
              onClick={() => assignMutation.mutate()}
            >
              {assignMutation.isPending ? "Assigning..." : "Assign"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
