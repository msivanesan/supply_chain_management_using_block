// src/components/SkeletonCard.jsx
import React from 'react';

export default function SkeletonCard() {
  return (
    <div className="card">
      <div className="bg-light" style={{ height: 160 }} />
      <div className="card-body">
        <div className="placeholder-glow">
          <span className="placeholder col-7 mb-2" style={{ display: 'inline-block', height: 18 }}></span>
          <div className="mb-2"><span className="placeholder col-4" style={{ display: 'inline-block', height: 14 }}></span></div>
          <div><span className="placeholder col-6" style={{ display: 'inline-block', height: 14 }}></span></div>
        </div>
      </div>
    </div>
  );
}
