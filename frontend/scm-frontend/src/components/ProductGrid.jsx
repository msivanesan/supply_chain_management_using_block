// src/components/ProductGrid.jsx
import React from 'react';
import ProductCard from './ProductCard';
import SkeletonCard from './SkeletonCard';

export default function ProductGrid({ products = [], isLoading = false }) {
  const list = Array.isArray(products) ? products : [];

  return (
    <div className="row row-cols-1 row-cols-sm-2 row-cols-md-3 row-cols-lg-4 g-3">
      {isLoading
        ? Array.from({ length: 8 }).map((_, i) => (
            <div className="col" key={`skeleton-${i}`}>
              <SkeletonCard />
            </div>
          ))
        : list.length > 0
        ? list.map((p) => (
            <div className="col" key={p._id || p.id || JSON.stringify(p).slice(0, 8)}>
              <ProductCard product={p} />
            </div>
          ))
        : (
          <div className="col-12">
            <div className="card p-4 text-center">
              <div className="card-body text-muted">No products found.</div>
            </div>
          </div>
        )}
    </div>
  );
}
