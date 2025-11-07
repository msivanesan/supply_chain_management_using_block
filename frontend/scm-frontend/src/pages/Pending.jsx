// src/pages/Pending.jsx
import React, { useState, useEffect } from 'react';
import { usePendingForMe, usePendingOwner } from '../hooks/usePending';
import ProductGrid from '../components/ProductGrid';
import { useConfirmReceive } from '../hooks/useConfirmReceive';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useWhoami } from '../hooks/useWhoami';

export default function Pending() {
  const { data: whoamiData, isLoading: userLoading } = useWhoami();
  const role = whoamiData?.user?.role || whoamiData?.role || null;

  const [tab, setTab] = useState('forMe');
  const { data: forMe = [], isLoading: loadingForMe, isError: errForMe } = usePendingForMe();
  const { data: owned = [], isLoading: loadingOwned, isError: errOwned } = usePendingOwner();

  const qc = useQueryClient();
  const confirm = useConfirmReceive();

  useEffect(() => {
    // auto-select correct tab based on role
    if (role === 'manufacturer') setTab('owned');
    if (role === 'retailer') setTab('forMe');
  }, [role]);

  const handleConfirm = async (productId) => {
    if (!window.confirm('Confirm you have received this product?')) return;
    try {
      await confirm.mutateAsync(productId);
      qc.invalidateQueries({ queryKey: ['pendingForMe'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.invalidateQueries({ queryKey: ['product'] });
    } catch (err) {
      console.error('Confirm failed', err);
    }
  };

  if (userLoading) {
    return <div className="container mt-4 text-center">Loading user info...</div>;
  }

  // hide tabs dynamically based on role
  const showForMe = role !== 'manufacturer';
  const showOwned = role !== 'retailer';

  return (
    <div className="container mt-4">
      <h3>Pending Transfers</h3>

      {/* Tabs */}
      <ul className="nav nav-tabs my-3">
        {showForMe && (
          <li className="nav-item">
            <button
              className={`nav-link ${tab === 'forMe' ? 'active' : ''}`}
              onClick={() => setTab('forMe')}
            >
              Pending For Me
            </button>
          </li>
        )}
        {showOwned && (
          <li className="nav-item">
            <button
              className={`nav-link ${tab === 'owned' ? 'active' : ''}`}
              onClick={() => setTab('owned')}
            >
              Pending (Owned)
            </button>
          </li>
        )}
      </ul>

      {/* Tab Content */}
      {tab === 'forMe' && showForMe && (
        <>
          {loadingForMe ? (
            <ProductGrid isLoading products={[]} />
          ) : errForMe ? (
            <div className="alert alert-danger">Failed to load pending items for you.</div>
          ) : forMe.length === 0 ? (
            <div className="alert alert-info">No pending products waiting for you.</div>
          ) : (
            <div className="row g-3">
              {forMe.map((p) => (
                <div className="col-12 col-sm-6 col-md-4 col-lg-3" key={p._id || p.productId}>
                  <div className="card h-100">
                    <div style={{ padding: 8 }}>
                      <div style={{ marginBottom: 8 }}>
                        <img
                          alt={p?.metadataSnapshot?.name}
                          src={
                            (p?.metadataSnapshot?.image?.cid &&
                              `${import.meta.env.VITE_IPFS_GATEWAY || 'https://ipfs.io'}/ipfs/${p.metadataSnapshot.image.cid}`) ||
                            (p.imageCid &&
                              `${import.meta.env.VITE_IPFS_GATEWAY || 'https://ipfs.io'}/ipfs/${p.imageCid}`)
                          }
                          style={{
                            width: '100%',
                            height: 140,
                            objectFit: 'cover',
                            borderRadius: 4,
                          }}
                          onError={(e) => (e.target.style.display = 'none')}
                        />
                      </div>

                      <h6 style={{ margin: 0 }}>{p?.metadataSnapshot?.name}</h6>
                      <p className="text-muted small mb-2">
                        SKU: {p?.metadataSnapshot?.sku || '-'}
                      </p>

                      <div className="d-flex gap-2">
                        <Link
                          to={`/products/${p._id || p.productId}`}
                          className="btn btn-sm btn-outline-primary"
                        >
                          View
                        </Link>

                        <button
                          className="btn btn-sm btn-success"
                          onClick={() => handleConfirm(p.productId || p._id)}
                          disabled={confirm.isPending}
                        >
                          {confirm.isPending ? 'Confirming...' : 'Confirm'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'owned' && showOwned && (
        <>
          {loadingOwned ? (
            <ProductGrid isLoading products={[]} />
          ) : errOwned ? (
            <div className="alert alert-danger">Failed to load owned pending products.</div>
          ) : owned.length === 0 ? (
            <div className="alert alert-info">No owned products are pending confirmation.</div>
          ) : (
            <ProductGrid products={owned} />
          )}
        </>
      )}
    </div>
  );
}
