// src/components/ProductCard.jsx
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

const DEFAULT_GATEWAYS = [
  (env) => env?.VITE_IPFS_GATEWAY && `${env.VITE_IPFS_GATEWAY}/ipfs/`,
  () => 'https://ipfs.io/ipfs/',
  () => 'https://cloudflare-ipfs.com/ipfs/',
].filter(Boolean);

export default function ProductCard({ product }) {
  const meta = product?.metadataSnapshot || {};
  const thumbCid = meta?.image?.cid || product?.imageCid || meta?.imageCid || product?.metadataCid;
  const env = import.meta.env;
  const gateways = useMemo(() => DEFAULT_GATEWAYS.map((g) => g(env)).filter(Boolean), [env]);

  const [gwIndex, setGwIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const ipfsSrc = thumbCid && gateways.length ? `${gateways[gwIndex]}${thumbCid}` : null;

  const handleImgError = () => {
    if (gwIndex < gateways.length - 1) setGwIndex((i) => i + 1);
    else setFailed(true);
  };

  const handleRetry = () => {
    setFailed(false);
    setGwIndex(0);
  };

  const ownerShort = product?.owner ? `${product.owner.slice(0, 6)}...${product.owner.slice(-4)}` : 'unknown';

  return (
    <div className="card h-100">
      {ipfsSrc && !failed ? (
        <img
          src={ipfsSrc}
          alt={meta?.name || product?.name || 'product image'}
          className="card-img-top card-thumb"
          loading="lazy"
          onError={handleImgError}
        />
      ) : (
        <div className="bg-light d-flex align-items-center justify-content-center" style={{ height: 160 }}>
          <div className="text-center">
            <div className="text-muted mb-2">Image unavailable</div>
            {thumbCid ? (
              <button className="btn btn-sm btn-outline-secondary" onClick={handleRetry}>
                Retry
              </button>
            ) : (
              <small className="text-muted">No image</small>
            )}
          </div>
        </div>
      )}

      <div className="card-body d-flex flex-column">
        <h6 className="card-title mb-1">{meta?.name || product?.name || 'Unnamed Product'}</h6>
        <p className="text-muted small mb-2">SKU: {meta?.sku || product?.sku || '-'}</p>
        {meta?.description ? <p className="mb-2">{meta.description}</p> : null}
        <p className="text-muted small mb-2">Owner: {ownerShort}</p>

        <div className="mt-auto d-flex justify-content-between align-items-center">
          <Link to={`/products/${product?._id || product?.productId || product?.id}`} className="btn btn-sm btn-outline-primary">
            View
          </Link>
          {product?.pendingReceiver ? <span className="badge bg-warning text-dark">Pending</span> : null}
        </div>
      </div>
    </div>
  );
}
