// src/components/QrScannerModal.jsx
import React, { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";

/**
 * QrScannerModal
 * - show: boolean -> whether modal is visible
 * - onClose: () => void -> called when user closes modal
 * - onScan: (text: string) => void -> called with scanned text (called once per open)
 *
 * Important usage note (parent):
 *  - In onScan handler, immediately set show=false (close modal) or ensure parent stops showing this modal.
 *  - Example:
 *      const onScan = (txt) => { setShowScanner(false); handleDecoded(txt); }
 */
export default function QrScannerModal({ show = false, onClose = () => {}, onScan = () => {} }) {
  const containerId = "qr-scanner-container";
  const scannerRef = useRef(null);
  const [running, setRunning] = useState(false);
  const consumedRef = useRef(false); // ensure onScan called once per open
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  // start scanner when show turns true
  useEffect(() => {
    if (!show) {
      // ensure cleanup if modal hidden
      (async () => {
        await stopAndClear();
        consumedRef.current = false;
      })();
      return;
    }

    // reset consumed flag per open
    consumedRef.current = false;

    let started = false;
    const startScanner = async () => {
      try {
        // create instance if not present
        if (!scannerRef.current) {
          scannerRef.current = new Html5Qrcode(containerId, { verbose: false });
        }

        // query cameras
        const devices = await Html5Qrcode.getCameras();
        const cameraId = devices && devices.length ? devices[0].id : null;
        if (!cameraId) {
          console.warn("No camera found");
          return;
        }

        // start with callbacks
        await scannerRef.current.start(
          cameraId,
          { fps: 10, qrbox: { width: 300, height: 300 } },
          (decodedText) => {
            // ensure only first decode is used
            if (consumedRef.current) return;
            consumedRef.current = true;

            // close modal first (parent should hide this modal)
            try {
              // call onScan and let parent close modal
              onScan && onScan(decodedText);
            } catch (err) {
              console.error("onScan handler error:", err);
            } finally {
              // best-effort cleanup
              (async () => {
                await stopAndClear();
              })();
            }
          },
          (errorMessage) => {
            // decode failure for a frame — ignore silently
          }
        );

        started = true;
        if (isMounted.current) setRunning(true);
      } catch (err) {
        console.error("Failed to start scanner:", err);
        // cleanup on error
        await stopAndClear();
      }
    };

    startScanner();

    // cleanup when show toggles off or component unmounts
    return () => {
      (async () => {
        if (started) {
          await stopAndClear();
        } else {
          // still ensure instance cleared
          await stopAndClear();
        }
      })();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);

  // unified stop + clear
  async function stopAndClear() {
    try {
      if (scannerRef.current) {
        // stop() may throw if it's not running; guard with try/catch
        try {
          await scannerRef.current.stop();
        } catch (stopErr) {
          // ignore
        }
        try {
          await scannerRef.current.clear();
        } catch (clearErr) {
          // ignore
        }
        scannerRef.current = null;
      }
    } catch (err) {
      console.warn("stopAndClear error:", err);
    } finally {
      if (isMounted.current) setRunning(false);
    }
  }

  // Manual close handler (user pressed close)
  const handleClose = async () => {
    await stopAndClear();
    consumedRef.current = false;
    onClose && onClose();
  };

  if (!show) return null;

  return (
    <div className="modal show d-block" tabIndex="-1" role="dialog" style={{ background: "rgba(0,0,0,0.45)" }}>
      <div className="modal-dialog modal-dialog-centered modal-sm" role="document">
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title">Scan QR</h5>
            <button type="button" className="btn-close" aria-label="Close" onClick={handleClose}></button>
          </div>

          <div className="modal-body">
            <div id={containerId} style={{ width: "100%", minHeight: 320 }} />
            <div className="mt-2 text-center small text-muted">
              {running ? "Scanning... point camera at QR" : "Initializing camera..."}
            </div>
          </div>

          <div className="modal-footer">
            <button className="btn btn-secondary btn-sm" onClick={handleClose}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
