// src/pages/Products.jsx
import React, { useState, useEffect } from 'react';
import { useProducts } from '../hooks/useProducts';
import ProductGrid from '../components/ProductGrid';

export default function Products() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const limit = 12;

  const { data, isLoading, isError } = useProducts({ page, limit, q });

  useEffect(() => {
    if (data) {
      console.debug('[Products] raw /api/products response:', data);
    }
  }, [data]);

  // Your backend returns { meta: {...}, data: [ ...products ] }
  const products = Array.isArray(data?.data) ? data.data : [];

  return (
    <div>
      <div className="d-flex mb-3 gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search products..."
          className="form-control"
        />
        <button
          className="btn btn-primary"
          onClick={() => {
            setPage(1);
          }}
        >
          Search
        </button>
      </div>

      {isError ? (
        <div className="alert alert-danger">Failed to load products</div>
      ) : (
        <ProductGrid products={products} isLoading={isLoading} />
      )}

      <div className="d-flex justify-content-center mt-4">
        <nav>
          <ul className="pagination">
            <li className={`page-item ${page <= 1 ? 'disabled' : ''}`}>
              <button className="page-link" onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Previous
              </button>
            </li>
            <li className="page-item disabled">
              <span className="page-link">Page {page}</span>
            </li>
            <li className={`page-item ${products.length < limit ? 'disabled' : ''}`}>
              <button className="page-link" onClick={() => setPage((p) => p + 1)}>
                Next
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  );
}
