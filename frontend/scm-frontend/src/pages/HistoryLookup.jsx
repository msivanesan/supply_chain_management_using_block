// src/pages/HistoryLookup.jsx
import React, { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import api from "../api";
import QrScannerModal from "../components/QrScannerModal";
import { decryptQrPayload } from "../utils/decryptQrPayload";
import { inlineImages } from "../utils/inlineImages";
import html2pdf from "html2pdf.js";

export default function HistoryLookup() {
  const [productId, setProductId] = useState(null);
  const [showScanner, setShowScanner] = useState(false);
  const scanConsumed = useRef(false);
  const viewRef = useRef(null);

  const historyQuery = useQuery({
    queryKey: ["history", productId],
    queryFn: async () => {
      // encode productId safely into the URL
      const id = encodeURIComponent(productId);
      const res = await api.get(`/api/history/${id}`, {
        headers: {
          "x-api-key": import.meta.env.VITE_HISTORY_API_KEY || "",
          "Content-Type": "application/json",
        },
      });
      return res.data;
    },
    enabled: !!productId,
    retry: false,
    refetchOnWindowFocus: false,
  });

  async function onScanResult(scannedText) {
    // Guard multiple callbacks
    if (scanConsumed.current) return;
    scanConsumed.current = true;

    // Close scanner first — allows QrScannerModal to stop camera
    setShowScanner(false);

    // wait a tiny bit for modal unmount/cleanup to happen
    await new Promise((r) => setTimeout(r, 180));

    try {
      // decrypt (this util should handle decodeURIComponent internally)
      const decoded = decryptQrPayload(scannedText); // expects { productId }
      if (decoded?.productId) {
        setProductId(decoded.productId);
      } else {
        throw new Error("Decoded QR did not contain a productId");
      }
    } catch (err) {
      // Allow retry on failure
      scanConsumed.current = false;
      console.error("QR decode/fetch error:", err);
      alert(err?.message || "Failed to decode QR payload. Please try again.");
    }
  }

  async function exportToPdf() {
    if (!historyQuery.data) {
      alert("Nothing to export");
      return;
    }
    const container = viewRef.current;
    if (!container) return;

    try {
      await inlineImages(container);

      const opt = {
        margin: 10,
        filename: `product-${historyQuery.data.productId}-history.pdf`,
        image: { type: "jpeg", quality: 0.95 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
      };

      const clone = container.cloneNode(true);
      clone.style.padding = "12px";
      document.body.appendChild(clone);

      await html2pdf().from(clone).set(opt).save();

      document.body.removeChild(clone);
      alert("PDF exported successfully");
    } catch (err) {
      console.error("Export failed:", err);
      alert("Failed to export PDF. See console for details.");
    }
  }

  const data = historyQuery.data;
  const gateway = import.meta.env.VITE_IPFS_GATEWAY || "http://localhost:8080";

  return (
    <div className="container mt-4">
      <div className="card shadow-sm">
        <div className="card-body">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 className="mb-0">📦 Product History</h5>
              <small className="text-muted">Scan product QR to view its blockchain trail.</small>
            </div>
            <div>
              <button
                className="btn btn-primary btn-sm me-2"
                onClick={() => {
                  scanConsumed.current = false;
                  setShowScanner(true);
                }}
              >
                📷 Scan QR
              </button>

              <button
                className="btn btn-outline-success btn-sm me-2"
                onClick={exportToPdf}
                disabled={!data || historyQuery.isFetching}
                title={!data ? "Scan a product first" : "Export the displayed history"}
              >
                ⤓ Export as PDF
              </button>

              <button
                className="btn btn-outline-secondary btn-sm"
                onClick={() => {
                  setProductId(null);
                  scanConsumed.current = false;
                }}
              >
                Clear
              </button>
            </div>
          </div>

          <div ref={viewRef}>
            {historyQuery.isFetching && (
              <div className="text-center py-4">
                <div className="spinner-border" role="status" />
                <div className="text-muted mt-2">Fetching product history...</div>
              </div>
            )}

            {historyQuery.isError && (
              <div className="alert alert-danger">
                {historyQuery.error?.response?.data?.message ||
                  historyQuery.error?.message ||
                  "Failed to fetch product history"}
              </div>
            )}

            {data && (
              <>
                <div className="row mb-4">
                  <div className="col-md-4">
                    <img
                      src={`${gateway}/ipfs/${data.dbRecord?.imageCid}`}
                      alt="Product"
                      className="img-fluid rounded border"
                    />
                  </div>
                  <div className="col-md-8">
                    <h4>{data.dbRecord?.metadataSnapshot?.name}</h4>
                    <p className="text-muted mb-1">
                      SKU: {data.dbRecord?.metadataSnapshot?.sku}
                    </p>
                    <p>{data.dbRecord?.metadataSnapshot?.description}</p>
                    <ul className="list-unstyled small mb-2">
                      <li>
                        <strong>Manufacturer:</strong>{" "}
                        {data.dbRecord?.metadataSnapshot?.manufacturer}
                      </li>
                      <li>
                        <strong>Price:</strong>{" "}
                        {data.dbRecord?.metadataSnapshot?.price || "N/A"}
                      </li>
                      <li>
                        <strong>Created At:</strong>{" "}
                        {new Date(data.dbRecord?.createdAt).toLocaleString()}
                      </li>
                    </ul>
                  </div>
                </div>

                <h6 className="mb-3">👥 Participants</h6>
                <div className="row">
                  {Object.values(data.participants || {}).map((p) => (
                    <div key={p.walletAddress} className="col-md-6 mb-2">
                      <div className="border rounded p-2 small">
                        <strong>{p.username}</strong>
                        <br />
                        <span className="text-muted">Role: {p.role}</span>
                        <br />
                        {/* <span className="text-muted">Wallet: {p.walletAddress}</span> */}
                      </div>
                    </div>
                  ))}
                </div>

                <h6 className="mt-4 mb-3">🔗 Transfer Timeline</h6>
                <ul className="timeline list-unstyled">
                  {data.transferSequence?.map((t, i) => (
                    <li key={i} className="mb-3 border-start ps-3">
                      <div>
                        <strong>{t.step}</strong>{" "}
                        <span className="text-muted small">
                          (Block #{t.blockNumber || "—"})
                        </span>
                      </div>
                      <div className="small">
                        {t.fromUser && <div>From: {t.fromUser.username} ({t.fromUser.role})</div>}
                        {t.toUser && <div>To: {t.toUser.username} ({t.toUser.role})</div>}
                        {t.receiverUser && (
                          <div>
                            Receiver: {t.receiverUser.username} ({t.receiverUser.role})
                          </div>
                        )}
                      </div>
                      <div className="text-muted small">
                        Tx: {t.txHash ? `${t.txHash.slice(0, 10)}...` : "—"}
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {!data && !historyQuery.isFetching && !historyQuery.isError && (
              <div className="text-center py-5 text-muted">Scan a QR to view product details.</div>
            )}
          </div>
        </div>
      </div>

      <QrScannerModal
        show={showScanner}
        onClose={() => {
          setShowScanner(false);
          // allow re-open
          scanConsumed.current = false;
        }}
        onScan={onScanResult}
      />
    </div>
  );
}
