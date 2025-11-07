// src/utils/generateQr.js
import CryptoJS from "crypto-js";
import QRCode from "qrcode";

/**
 * generateEncryptedQr
 * - productId: string
 * Returns: { cipherText, dataUrl }
 */
export async function generateEncryptedQr(productId) {
  if (!productId) throw new Error("productId required");

  const secret = import.meta.env.VITE_QR_SECRET || "";
  const payload = { productId: String(productId), ts: Date.now(), app: "scm-dapp" };

  let cipherText;
  if (secret) {
    cipherText = CryptoJS.AES.encrypt(JSON.stringify(payload), secret).toString();
  } else {
    // fallback (not secure)
    cipherText = btoa(JSON.stringify(payload));
  }

  // Generate QR data URL (PNG). Adjust size/margin as needed.
  const dataUrl = await QRCode.toDataURL(cipherText, { margin: 1, width: 400 });

  return { cipherText, dataUrl };
}
