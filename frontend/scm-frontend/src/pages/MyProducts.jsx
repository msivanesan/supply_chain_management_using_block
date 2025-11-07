// src/pages/MyProducts.jsx
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ProductGrid from '../components/ProductGrid';
import { useMyProducts } from '../hooks/useMyProducts';
import { useWhoami } from '../hooks/useAuth';
import AssignModal from '../components/AssignModal';
import { useAssignees } from '../hooks/useAssignees'; // will be used to enrich owner username

export default function MyProducts() {
  const { data: myProducts = [], isLoading, isError, refetch } = useMyProducts();
  const { data: whoamiData } = useWhoami();
  const whoami = whoamiData?.user || whoamiData || null;
  const currentWallet = (whoami?.walletAddress || '').toLowerCase();
  const currentRole = (whoami?.role || '').toLowerCase();

  // fetch assignees so we can map walletAddress -> username/role
  const { data: assigneesRaw = [], isLoading: assigneesLoading } = useAssignees({ page: 1, limit: 500 });

  // normalize assignees array shape defensively
  const assignees = Array.isArray(assigneesRaw)
    ? assigneesRaw
    : (assigneesRaw?.data || assigneesRaw?.list || []);

  const walletToUser = useMemo(() => {
    const map = {};
    (assignees || []).forEach((u) => {
      if (u?.walletAddress) map[u.walletAddress.toLowerCase()] = u;
    });
    return map;
  }, [assignees]);

  const products = Array.isArray(myProducts) ? myProducts : [];

  const [assignModal, setAssignModal] = useState({ open: false, productId: null });

  const openAssign = (product) => {
    setAssignModal({ open: true, productId: product.productId || product._id });
  };

  const onAssignClose = () => setAssignModal({ open: false, productId: null });

  const pendingCount = useMemo(() => products.filter(p => !!p.pendingReceiver).length, [products]);

  // enrich products with ownerUsername when available
  const enriched = useMemo(() => {
    return (products || []).map((p) => {
      const owner = (p.owner || '').toLowerCase();
      const ownerObj = walletToUser[owner];
      return {
        ...p,
        ownerUsername: ownerObj ? ownerObj.username : undefined,
      };
    });
  }, [products, walletToUser]);

  return (
    <div className="container mt-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h3 className="mb-0">My Products</h3>
        <div>
  {/* Only manufacturers can create products */}
  {currentRole === 'manufacturer' ? (
    <Link to="/products/upload" className="btn btn-primary btn-sm me-2">Create Product</Link>
  ) : null}

  {/* keep refresh for everyone */}
  <button className="btn btn-outline-secondary btn-sm" onClick={() => { refetch(); }}>
    Refresh
  </button>
</div>

      </div>

      {isLoading ? (
        <div className="text-center py-5">Loading your products...</div>
      ) : isError ? (
        <div className="alert alert-danger">Failed to load your products.</div>
      ) : products.length === 0 ? (
        <div className="alert alert-info">You don't have any products yet.</div>
      ) : (
        <>
          <div className="mb-2 small text-muted">You own {products.length} product{products.length !== 1 ? 's' : ''} • Pending: {pendingCount}</div>

          <ProductGrid
            products={enriched}
            assignCallback={openAssign}
            currentWallet={currentWallet}
            currentRole={currentRole}
          />
        </>
      )}

      {assignModal.open && (
        <AssignModal
          productId={assignModal.productId}
          onClose={onAssignClose}
        />
      )}
    </div>
  );
}
