// src/utils/decryptQr.js
import CryptoJS from "crypto-js";

/**
 * decryptQrPayload
 * - Accepts cipherText (string) from QR payload
 * - Uses VITE_QR_SECRET to AES-decrypt (UTF8 JSON). If secret missing, tries base64 decode.
 * - Returns parsed object on success, or null on failure.
 */
export function decryptQrPayload(cipherText) {
  if (!cipherText || typeof cipherText !== "string") return null;
  const secret = import.meta.env.VITE_QR_SECRET || "";

  try {
    if (secret) {
      const bytes = CryptoJS.AES.decrypt(cipherText, secret);
      const plaintext = bytes.toString(CryptoJS.enc.Utf8);
      if (!plaintext) throw new Error("Empty plaintext after decrypt");
      return JSON.parse(plaintext);
    } else {
      // fallback decode base64
      const decoded = atob(cipherText);
      return JSON.parse(decoded);
    }
  } catch (err) {
    console.warn("decryptQrPayload failed:", err);
    return null;
  }
}
