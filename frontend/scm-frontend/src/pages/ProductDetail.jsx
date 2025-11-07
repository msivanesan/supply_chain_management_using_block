// src/pages/ProductDetail.jsx
import React, { useEffect, useMemo, useState } from "react";
import { useParams, useLocation } from "react-router-dom";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { useProduct } from "../hooks/useProduct";
import { useWhoami } from "../hooks/useAuth";
import { useAssignees } from "../hooks/useAssignees";
import AssignModal from "../components/AssignModal";
import { generateEncryptedQr } from "../utils/generateQr";
import api from "../api";

/**
 * ProductDetail
 * - QR generation controls are available only to owner who is manufacturer
 * - Confirm Receive implemented for pending receivers
 */
export default function ProductDetail() {
  const { id } = useParams();
  const location = useLocation();
  const qc = useQueryClient();

  // --- hooks (always same order) ---
  const { data: product, isLoading, isError } = useProduct(id); // 1
  const { data: whoamiRaw } = useWhoami(); // 2
  const { data: assigneesRaw, isLoading: assigneesLoading } = useAssignees({ page: 1, limit: 500 }); // 3

  // local state hooks
  const [showAssign, setShowAssign] = useState(false); // 4
  const [qrDataUrl, setQrDataUrl] = useState(location?.state?.qrDataUrl || null); // 5
  const [cipherText, setCipherText] = useState(location?.state?.cipherText || null); // 6
  const [qrGenerating, setQrGenerating] = useState(false); // 7
  const [gwIndex, setGwIndex] = useState(0); // 8
  const [imgFailed, setImgFailed] = useState(false); // 9
  const [assigning, setAssigning] = useState(false); // 10

  // --- derived values ---
  const whoami = useMemo(() => whoamiRaw?.user || whoamiRaw || null, [whoamiRaw]);
  const currentWallet = (whoami?.walletAddress || "").toLowerCase();
  const currentRole = ((whoami?.role) || "").toLowerCase();

  const assignees = useMemo(() => {
    if (!assigneesRaw) return [];
    if (Array.isArray(assigneesRaw)) return assigneesRaw;
    if (Array.isArray(assigneesRaw.data)) return assigneesRaw.data;
    if (Array.isArray(assigneesRaw.list)) return assigneesRaw.list;
    for (const v of Object.values(assigneesRaw)) if (Array.isArray(v)) return v;
    return [];
  }, [assigneesRaw]);

  const ownerWallet = (product?.owner || "").toLowerCase();
  const isOwner = ownerWallet && currentWallet && ownerWallet === currentWallet;
  const isPendingReceiver = !!product?.pendingReceiver && (product.pendingReceiver || "").toLowerCase() === currentWallet;
  const ownerCanAssign = isOwner && currentRole !== "retailer";

  const meta = product?.metadataSnapshot || {};
  const imgCid = meta?.image?.cid || product?.imageCid || null;
  const gateways = [import.meta.env.VITE_IPFS_GATEWAY || "https://ipfs.io", "https://cloudflare-ipfs.com", "https://dweb.link"];
  const imgUrl = !imgFailed && imgCid ? `${gateways[gwIndex]}/ipfs/${imgCid}` : null;

  const ownerUser = assignees.find((u) => (u.walletAddress || "").toLowerCase() === ownerWallet);
  const ownerUsername = ownerUser ? `${ownerUser.username} (${ownerUser.role})` : "Unknown user";

  const assignedUser = assignees.find(
    (u) =>
      u.walletAddress &&
      product?.pendingReceiver &&
      (u.walletAddress || "").toLowerCase() === (product.pendingReceiver || "").toLowerCase()
  );
  const assignedDisplay = assignedUser
    ? `${assignedUser.username} (${assignedUser.role}) — ${assignedUser.walletAddress.slice(0, 6)}...${assignedUser.walletAddress.slice(-4)}`
    : product?.pendingReceiver
    ? `${product.pendingReceiver.slice(0, 6)}...${product.pendingReceiver.slice(-4)}`
    : null;

  // image error handler
  function handleImgError() {
    if (gwIndex < gateways.length - 1) setGwIndex((i) => i + 1);
    else setImgFailed(true);
  }

  // Determine whether to show QR controls: ONLY when user is owner AND role === 'manufacturer'
  const showQrControls = isOwner && currentRole === "manufacturer";

  // --- QR generation on demand ---
  async function handleGenerateQr() {
    if (!product) {
      window.alert("Product not loaded yet.");
      return;
    }
    const productIdentifier = product.productId || product._id || product.id;
    if (!productIdentifier) {
      window.alert("Product identifier not available to generate QR.");
      return;
    }

    try {
      setQrGenerating(true);
      const { dataUrl, cipherText: ct } = await generateEncryptedQr(String(productIdentifier));
      setQrDataUrl(dataUrl);
      setCipherText(ct);
    } catch (err) {
      console.error("QR generation failed:", err);
      window.alert("Failed to generate QR. Check console for details.");
    } finally {
      setQrGenerating(false);
    }
  }

  function downloadQr() {
    if (!qrDataUrl || !product) return;
    const name = (product?.metadataSnapshot?.name || product?.name || `product-${product.productId || product._id || ""}`)
      .replace(/\s+/g, "_")
      .replace(/[^a-zA-Z0-9_\-]/g, "")
      .slice(0, 40);
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `${name}-qr.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // ----------------------------
  // Confirm Receive mutation (for pendingReceiver)
  // ----------------------------
  const confirmMutation = useMutation({
    mutationFn: async () => {
      // backend expects { productId } in body
      const payload = { productId: product.productId || product._id || product.id };
      const res = await api.post("/api/products/confirm", payload);
      return res.data;
    },
    onMutate: async () => {
      // optimistic UX: set assigning/loading state
      setAssigning(true);
    },
    onSuccess: async (resp) => {
      // invalidate queries to refresh product lists/details
      await qc.invalidateQueries({ queryKey: ["product", id] });
      await qc.invalidateQueries({ queryKey: ["products"] });
      await qc.invalidateQueries({ queryKey: ["myProducts"] });
      await qc.invalidateQueries({ queryKey: ["pending"] });
      setAssigning(false);
      window.alert("✅ Product confirmed successfully. You are now the owner.");
    },
    onError: (err) => {
      console.error("Confirm receive failed:", err);
      setAssigning(false);
      const msg = err?.response?.data?.message || err?.message || "Failed to confirm receipt";
      window.alert(`❌ ${msg}`);
    },
  });

  // ----------------------------
  // Render states
  // ----------------------------
  if (isLoading) {
    return (
      <div className="text-center mt-5">
        <div className="spinner-border" role="status" />
        <div className="mt-2 text-muted">Loading product...</div>
      </div>
    );
  }

  if (isError || !product) {
    return <div className="alert alert-danger">Failed to load product.</div>;
  }

  return (
    <div className="container mt-4">
      <div className="card shadow-sm">
        {imgUrl ? (
          <img src={imgUrl} alt={meta.name || "product"} className="card-img-top" style={{ maxHeight: 400, objectFit: "contain" }} onError={handleImgError} />
        ) : (
          <div className="bg-light text-center py-5 text-muted">Image unavailable</div>
        )}

        <div className="card-body">
          <div className="d-flex justify-content-between align-items-start mb-3">
            <div>
              <h3 className="card-title">{meta.name || "Unnamed product"}</h3>
              <p className="text-muted mb-1">SKU: {meta.sku || "-"}</p>
            </div>

            {/* QR area: ONLY visible to owner who is manufacturer */}
            {showQrControls && (
              <div className="text-end">
                {qrGenerating ? (
                  <div className="small text-muted">
                    <span className="spinner-border spinner-border-sm me-2" role="status" />
                    Generating QR...
                  </div>
                ) : qrDataUrl ? (
                  <div className="d-flex flex-column align-items-end">
                    <img src={qrDataUrl} alt="product-qr" style={{ width: 140, height: 140 }} className="mb-2 border" />
                    <div>
                      <button className="btn btn-sm btn-outline-primary me-2" onClick={downloadQr}>
                        Download QR
                      </button>
                      <button
                        className="btn btn-sm btn-outline-secondary"
                        onClick={() => cipherText && navigator.clipboard?.writeText(cipherText)}
                      >
                        Copy QR Payload
                      </button>
                    </div>
                    <small className="text-muted mt-1">Only owner/manufacturer may generate or download</small>
                  </div>
                ) : (
                  <div className="d-flex flex-column align-items-end">
                    <button className="btn btn-sm btn-primary" onClick={handleGenerateQr} disabled={qrGenerating}>
                      {qrGenerating ? "Generating..." : "Generate QR"}
                    </button>
                    <small className="text-muted mt-2">Click to create a QR containing an encrypted product id.</small>
                  </div>
                )}
              </div>
            )}
          </div>

          {meta.description && <p className="mt-3">{meta.description}</p>}

          <hr />

          <p className="small mb-1">
            <strong>Owner:</strong> {ownerUsername} — {product.owner?.slice(0, 6)}...{product.owner?.slice(-4)}
          </p>

          <p className="small mb-1">
            <strong>Created:</strong> {new Date(product.createdAt).toLocaleString()}
          </p>

          {product.txHash && (
            <p className="small mb-1">
              <strong>Tx Hash:</strong>{" "}
              <a href={`https://sepolia.etherscan.io/tx/${product.txHash}`} target="_blank" rel="noreferrer">
                {product.txHash?.slice(0, 10)}...
              </a>
            </p>
          )}

          {product.pendingReceiver && (
            <div className="alert alert-info mt-3">
              <strong>Assigned to:</strong> {assigneesLoading ? <span>Loading assignee...</span> : <span>{assignedDisplay}</span>}
            </div>
          )}

          <div className="mt-4 d-flex flex-wrap gap-2">
            {ownerCanAssign && (
              <>
                <button className="btn btn-outline-primary" onClick={() => setShowAssign(true)} disabled={!!product.pendingReceiver || assigning}>
                  Assign
                </button>
                {showAssign && <AssignModal productId={product.productId || product._id} onClose={() => setShowAssign(false)} />}
              </>
            )}

            {/* Confirm Receive: only visible to pendingReceiver */}
            {isPendingReceiver && (
              <button
                className="btn btn-success"
                onClick={() => {
                  // small confirmation
                  if (!window.confirm("Confirm you have received this product and want to claim ownership?")) return;
                  confirmMutation.mutate();
                }}
                disabled={confirmMutation.isPending || assigning}
              >
                {confirmMutation.isPending ? "Confirming..." : "Confirm Receive"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
