// src/pages/Home.jsx
import React from "react";

export default function Home() {
  return (
    <div className="container mt-5">
      {/* Hero Section */}
      <section className="text-center mb-5">
        <h1 className="display-5 fw-bold text-dark mb-3">
          Supply Chain Management dApp
        </h1>
        <p className="text-muted fs-5 mx-auto" style={{ maxWidth: "720px" }}>
          A decentralized solution for transparent, secure, and verifiable
          product tracking — from manufacturing to retail. Built on blockchain
          for trust and powered by IPFS for distributed storage.
        </p>
      </section>

      <hr className="my-5" />

      {/* Features Section */}
      <section className="row text-center mb-5">
        <div className="col-md-4 mb-4">
          <div className="card h-100 shadow-sm border-0">
            <div className="card-body">
              <h5 className="card-title fw-semibold">🔗 Blockchain Verified</h5>
              <p className="card-text text-muted small">
                Every product transaction is recorded on-chain, ensuring data
                integrity and preventing fraud.
              </p>
            </div>
          </div>
        </div>

        <div className="col-md-4 mb-4">
          <div className="card h-100 shadow-sm border-0">
            <div className="card-body">
              <h5 className="card-title fw-semibold">🌐 IPFS Integration</h5>
              <p className="card-text text-muted small">
                Product metadata and images are stored on the InterPlanetary
                File System for decentralized, tamper-proof access.
              </p>
            </div>
          </div>
        </div>

        <div className="col-md-4 mb-4">
          <div className="card h-100 shadow-sm border-0">
            <div className="card-body">
              <h5 className="card-title fw-semibold">⚙️ Role-Based Access</h5>
              <p className="card-text text-muted small">
                Secure access control for manufacturers, distributors, and
                retailers ensures proper flow and ownership.
              </p>
            </div>
          </div>
        </div>
      </section>

      <hr className="my-5" />

      {/* About Section */}
      <section className="text-center">
        <h3 className="fw-bold mb-3">About the Project</h3>
        <p className="text-muted mx-auto" style={{ maxWidth: "700px" }}>
          This SCM dApp brings end-to-end transparency to the supply chain
          process. From production to distribution, each event is securely
          tracked, verifiable, and immutable — empowering organizations to build
          trust with their customers.
        </p>
        <p className="text-muted small mt-4">
          © {new Date().getFullYear()} SCM dApp — Designed for integrity and
          innovation in supply chain transparency.
        </p>
      </section>
    </div>
  );
}
