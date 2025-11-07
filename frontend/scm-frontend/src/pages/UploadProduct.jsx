// src/pages/UploadProduct.jsx
import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import api from "../api";
import { useWhoami } from "../hooks/useAuth";
import { generateEncryptedQr } from "../utils/generateQr";
import { useNavigate } from "react-router-dom";

export default function UploadProduct() {
  const { data: whoamiRaw, isLoading: whoamiLoading } = useWhoami();
  const whoami = whoamiRaw?.user || whoamiRaw || null;
  const username = whoami?.username || "";

  const navigate = useNavigate();
  const { register, handleSubmit, watch, reset } = useForm();
  const [filePreview, setFilePreview] = useState(null);
  const [progress, setProgress] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const file = watch("image");
  useEffect(() => {
    if (file && file.length > 0) {
      const f = file[0];
      const url = URL.createObjectURL(f);
      setFilePreview(url);
      return () => URL.revokeObjectURL(url);
    } else setFilePreview(null);
  }, [file]);

  if (whoamiLoading) return <div className="text-center py-5">Checking session...</div>;
  if (!whoami || (whoami.role || whoami.user?.role) && (whoami.role || whoami.user?.role).toLowerCase() !== "manufacturer") {
    return (
      <div className="container mt-4">
        <div className="alert alert-warning">Only manufacturers may upload products.</div>
      </div>
    );
  }

  const onSubmit = async (values) => {
    setError(null);
    setLoading(true);
    setProgress(0);

    try {
      const metadata = {
        name: values.name,
        sku: values.sku,
        description: values.description,
        price: values.price,
        manufacturer: username || import.meta.env.VITE_DEFAULT_MANUFACTURER || "",
      };

      const form = new FormData();
      form.append("metadata", JSON.stringify(metadata));
      if (values.image && values.image.length > 0) {
        form.append("image", values.image[0], values.image[0].name);
      }

      const res = await api.post("/api/products/upload", form, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (ev) => {
          if (ev.total) setProgress(Math.round((ev.loaded * 100) / ev.total));
        },
      });

      const created = res?.data?.product || res?.data?.data || res?.data;
      if (!created) throw new Error("Backend returned no product");

      // Generate QR (cipher + dataUrl)
      const productIdentifier = created.productId || created._id || created.id;
      let qr = null;
      try {
        qr = await generateEncryptedQr(String(productIdentifier));
      } catch (err) {
        console.warn("QR generation failed:", err);
      }

      // success toast (simple)
      window.alert("Product created successfully — redirecting to product page.");

      // Redirect to product detail and pass the QR via state
      const productPath = `/products/${created._id || created.productId || created.id}`;
      navigate(productPath, { replace: true, state: { qrDataUrl: qr?.dataUrl, cipherText: qr?.cipherText } });
    } catch (err) {
      console.error("Upload failed", err);
      setError(err?.response?.data?.message || err?.message || "Upload failed");
    } finally {
      setLoading(false);
      setProgress(0);
      reset();
    }
  };

  return (
    <div className="container mt-4">
      <h3>Upload Product</h3>
      <div className="card shadow-sm">
        <div className="card-body">
          <form onSubmit={handleSubmit(onSubmit)}>
            <div className="mb-3">
              <label className="form-label">Name</label>
              <input className="form-control" {...register("name", { required: true })} />
            </div>
            <div className="mb-3">
              <label className="form-label">SKU</label>
              <input className="form-control" {...register("sku", { required: true })} />
            </div>
            <div className="mb-3">
              <label className="form-label">Description</label>
              <textarea className="form-control" rows="3" {...register("description")} />
            </div>
            <div className="mb-3">
              <label className="form-label">Price</label>
              <input className="form-control" {...register("price")} />
            </div>
            <div className="mb-3">
              <label className="form-label">Image</label>
              <input type="file" accept="image/*" className="form-control" {...register("image")} />
              {filePreview && <img src={filePreview} alt="preview" className="img-thumbnail mt-2" style={{ maxWidth: 240 }} />}
            </div>

            {progress > 0 && (
              <div className="mb-3">
                <div className="progress">
                  <div className="progress-bar" role="progressbar" style={{ width: `${progress}%` }}>{progress}%</div>
                </div>
              </div>
            )}

            {error && <div className="alert alert-danger">{error}</div>}

            <div>
              <button className="btn btn-primary" type="submit" disabled={loading}>
                {loading ? "Uploading..." : "Create Product"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
