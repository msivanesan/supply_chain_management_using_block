// src/components/HistoryView.jsx
import React, { useMemo, useRef, useState } from "react";

/**
 * HistoryView with PDF export
 * Props:
 *  - data: history JSON returned from /api/history/:productId
 */
export default function HistoryView({ data }) {
  const reportRef = useRef(null);
  const [exporting, setExporting] = useState(false);

  if (!data) return null;

  const metadata = data.metadata || data.dbRecord?.metadataSnapshot || {};
  const dbRecord = data.dbRecord || {};
  const transferSequence = data.transferSequence || [];
  const ownershipChain = data.ownershipChain || [];
  const participants = Object.values(data.participants || {});
  const manufacturer =
    metadata.manufacturer ||
    import.meta.env.VITE_DEFAULT_MANUFACTURER ||
    "Unknown Manufacturer";

  // Image helpers
  const [imgFailed, setImgFailed] = useState(false);
  const imgCid =
    metadata?.image?.cid ||
    dbRecord?.imageCid ||
    metadata?.imageCid ||
    null;
  const gateways = [
    import.meta.env.VITE_IPFS_GATEWAY || "https://ipfs.io",
    "https://cloudflare-ipfs.com",
    "https://dweb.link",
  ];
  const imgUrl = imgCid && !imgFailed ? `${gateways[0]}/ipfs/${imgCid}` : null;
  const handleImgError = () => setImgFailed(true);

  const shortAddr = (addr) => (addr ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : "N/A");

  // PDF export function (html2canvas + jspdf). Dynamically imports libs.
  async function exportAsPdf() {
    // capture only the reportRef element
    const el = reportRef.current;
    if (!el) return window.alert("Nothing to export.");

    setExporting(true);
    try {
      // dynamic imports so dev server doesn't fail if libs aren't present
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import("html2canvas"),
        import("jspdf"),
      ]).catch(() => [null, null]);

      if (!html2canvas || !jsPDF) {
        // fallback to print (user-friendly)
        setExporting(false);
        const ok = window.confirm(
          "PDF libraries are not installed. Use browser Print dialog instead?"
        );
        if (ok) window.print();
        return;
      }

      // high-resolution capture
      const scale = 2; // increase for sharper images
      const canvas = await html2canvas(el, {
        scale,
        useCORS: true,
        logging: false,
        windowWidth: document.documentElement.scrollWidth,
        windowHeight: document.documentElement.scrollHeight,
      });

      const imgData = canvas.toDataURL("image/jpeg", 0.92);
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "pt",
        format: "a4",
      });

      // calc dimensions for A4
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();

      // canvas size in px
      const imgWidth = canvas.width;
      const imgHeight = canvas.height;

      // scale image to fit page width
      const ratio = pageWidth / imgWidth;
      const renderedHeight = imgHeight * ratio;

      let y = 0;
      // if fits on one page:
      if (renderedHeight <= pageHeight) {
        pdf.addImage(imgData, "JPEG", 0, 0, pageWidth, renderedHeight);
      } else {
        // split into pages by drawing image repeatedly with offset
        // convert px -> points using ratio; we use canvas height in points after scale
        let remainingHeight = imgHeight;
        const sliceHeightPx = Math.floor(pageHeight / ratio); // portion of canvas (px) that fits one PDF page
        let position = 0;

        while (remainingHeight > 0) {
          // create a temporary canvas to hold slice
          const tmpCanvas = document.createElement("canvas");
          tmpCanvas.width = imgWidth;
          tmpCanvas.height = Math.min(sliceHeightPx, remainingHeight);
          const ctx = tmpCanvas.getContext("2d");
          // draw portion of original canvas onto tmp
          ctx.drawImage(
            canvas,
            0,
            position,
            imgWidth,
            tmpCanvas.height,
            0,
            0,
            imgWidth,
            tmpCanvas.height
          );
          const sliceData = tmpCanvas.toDataURL("image/jpeg", 0.92);
          const sliceRenderedHeight = tmpCanvas.height * ratio;

          if (pdf.getPageInfo().pageNumber > 1 || y > 0) {
            pdf.addPage();
          }
          pdf.addImage(sliceData, "JPEG", 0, 0, pageWidth, sliceRenderedHeight);

          position += tmpCanvas.height;
          remainingHeight -= tmpCanvas.height;
          y += sliceRenderedHeight;
        }
      }

      // filename with product info
      const namePart = (metadata.name || `product-${data.productId || ""}`)
        .replace(/\s+/g, "_")
        .replace(/[^a-zA-Z0-9_\-]/g, "")
        .slice(0, 40);

      pdf.save(`${namePart}-history.pdf`);
    } catch (err) {
      console.error("Export failed", err);
      window.alert("Export to PDF failed. See console for details.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <div className="d-flex align-items-center justify-content-between mb-2">
        <h5 className="mb-0">Product History Report</h5>
        <div>
          <button
            className="btn btn-outline-secondary btn-sm me-2"
            onClick={() => window.print()}
            aria-label="Print report"
          >
            Print
          </button>

          <button
            className="btn btn-primary btn-sm"
            onClick={exportAsPdf}
            disabled={exporting}
            aria-label="Export report as PDF"
          >
            {exporting ? "Exporting..." : "Export PDF"}
          </button>
        </div>
      </div>

      {/* The printable/report area */}
      <div ref={reportRef} style={{ background: "white", padding: 8 }}>
        {/* Keep the same structure as earlier — product overview, owner, transfer sequence, etc. */}

        {/* Product Overview */}
        <div className="card shadow-sm mb-4">
          <div className="row g-0 align-items-center">
            <div className="col-md-4 text-center p-3">
              {imgUrl ? (
                <img
                  src={imgUrl}
                  alt={metadata.name || "Product image"}
                  onError={handleImgError}
                  className="img-fluid rounded shadow-sm"
                  style={{ maxHeight: "250px", objectFit: "contain" }}
                />
              ) : (
                <div
                  className="bg-light text-muted d-flex align-items-center justify-content-center rounded"
                  style={{ height: "200px" }}
                >
                  No image available
                </div>
              )}
            </div>
            <div className="col-md-8">
              <div className="card-body">
                <h4 className="card-title mb-2 fw-semibold">
                  {metadata.name || "Unnamed Product"}
                </h4>
                <p className="text-muted mb-1">
                  <strong>Product ID:</strong> {data.productId}
                </p>
                {metadata.sku && (
                  <p className="text-muted mb-1">
                    <strong>SKU:</strong> {metadata.sku}
                  </p>
                )}
                {metadata.batch && (
                  <p className="text-muted mb-1">
                    <strong>Batch:</strong> {metadata.batch}
                  </p>
                )}
                <p className="text-muted mb-1">
                  <strong>Manufacturer:</strong> {manufacturer}
                </p>
                {metadata.description && <p className="mt-2">{metadata.description}</p>}
                <p className="text-muted mb-1">
                  <strong>Created At:</strong>{" "}
                  {new Date(metadata.createdAt || dbRecord.createdAt).toLocaleString()}
                </p>
                {dbRecord.txHash && (
                  <p className="small">
                    <strong>Tx Hash:</strong>{" "}
                    <span className="text-monospace">{dbRecord.txHash}</span>
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Current Owner */}
        {dbRecord?.owner && (
          <div className="card border-success mb-4 shadow-sm">
            <div className="card-body">
              <h6 className="card-title text-success fw-bold mb-2">🧾 Current Owner</h6>
              <p className="mb-1">
                <strong>Address:</strong> {dbRecord.owner}
              </p>
              {participants
                .filter((u) => u.walletAddress?.toLowerCase() === dbRecord.owner?.toLowerCase())
                .map((u) => (
                  <p key={u._id} className="mb-0">
                    <strong>User:</strong> {u.username} ({u.role})
                  </p>
                ))}
            </div>
          </div>
        )}

        {/* Transfer Sequence */}
        <div className="mb-4">
          <h6 className="fw-bold mb-2">🔁 Transfer Sequence</h6>
          {transferSequence.length === 0 ? (
            <p className="text-muted small">No transfer history available.</p>
          ) : (
            <div className="timeline d-flex flex-column gap-3">
              {transferSequence.map((t, i) => (
                <div key={i} className="card shadow-sm">
                  <div className="card-body small">
                    <div className="d-flex justify-content-between">
                      <div>
                        <strong>{t.step}</strong>
                        {t.note && <div className="text-muted small">{t.note}</div>}
                      </div>
                      <span className="text-muted">
                        {t.ownerUser ? `${t.ownerUser.username} (${t.ownerUser.role})` : shortAddr(t.owner)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Ownership Chain */}
        <div className="mb-4">
          <h6 className="fw-bold mb-2">⛓️ Ownership Chain</h6>
          {ownershipChain.length === 0 ? (
            <p className="text-muted small">No ownership chain available.</p>
          ) : (
            <div className="d-flex flex-wrap gap-3">
              {ownershipChain.map((o, i) => (
                <div key={i} className="card border-info shadow-sm" style={{ minWidth: "220px" }}>
                  <div className="card-body small">
                    <p className="mb-1">
                      <strong>{o.user?.username || shortAddr(o.address)}</strong>
                    </p>
                    <p className="text-muted mb-1">{o.user?.role || "participant"}</p>
                    <p className="text-muted mb-0">Since Block: {o.sinceBlock || "N/A"}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Participants */}
        <div className="mb-4">
          <h6 className="fw-bold mb-2">👥 Participants</h6>
          {participants.length === 0 ? (
            <p className="text-muted small">No participants listed.</p>
          ) : (
            <div className="list-group">
              {participants.map((p) => (
                <div key={p.walletAddress} className="list-group-item d-flex justify-content-between align-items-center">
                  <div>
                    <strong>{p.username}</strong> <small className="text-muted">({p.role})</small>
                    <div className="small text-muted">{shortAddr(p.walletAddress)}</div>
                  </div>
                  <span className="badge bg-light text-muted">{p.walletAddress?.slice(0, 6)}...</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Raw data */}
        <details className="mt-4">
          <summary className="fw-semibold">🧩 Raw Data</summary>
          <pre className="bg-light p-3 mt-2 rounded" style={{ maxHeight: "300px", overflowY: "auto", fontSize: "0.85em" }}>
            {JSON.stringify(data, null, 2)}
          </pre>
        </details>
      </div>
    </>
  );
}
