// src/utils/decryptQrPayload.js
import CryptoJS from "crypto-js";

/**
 * Decrypts QR payload encrypted using AES.
 * @param {string} cipherText - The encrypted string (from QR)
 * @returns {object} { productId: <number> }
 */
export function decryptQrPayload(cipherText) {
  try {
    const bytes = CryptoJS.AES.decrypt(
      decodeURIComponent(cipherText),
      import.meta.env.VITE_QR_SECRET
    );
    const decrypted = bytes.toString(CryptoJS.enc.Utf8);
    if (!decrypted) throw new Error("Invalid QR data");
    return JSON.parse(decrypted);
  } catch (err) {
    console.error("QR Decrypt Error:", err);
    throw new Error("Failed to decode QR payload");
  }
}
