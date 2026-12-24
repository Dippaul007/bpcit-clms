"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";
import { Camera, Keyboard, ScanBarcode, XCircle } from "lucide-react";

interface BookScannerProps {
  onScan: (code: string) => void;
  disabled?: boolean;
  mode?: "student" | "book";
}

export function BookScanner({
  onScan,
  disabled = false,
  mode: scanTarget = "book",
}: BookScannerProps) {
  const isStudentMode = scanTarget === "student";
  const scannerTitle = isStudentMode
    ? "Student ID Barcode Scanner"
    : "Book Barcode & QR Scanner";
  const scannerHint = isStudentMode
    ? "USB Barcode Scanner Ready — point and scan any student ID card, or enter the Enrollment Number manually below."
    : "USB Barcode Scanner Ready — point and scan any book label, or enter the Copy ID manually below.";
  const inputPlaceholder = isStudentMode
    ? "Enter Enrollment Number (e.g. CSE-2024-03-015)"
    : "Enter Copy ID (e.g. CSE000001)";
  const [mode, setMode] = useState<"usb" | "camera">("usb");
  const [manualCode, setManualCode] = useState("");
  const lastScanRef = useRef<{ code: string; time: number }>({ code: "", time: 0 });
  const usbBufferRef = useRef<string>("");
  const usbTimerRef = useRef<NodeJS.Timeout | null>(null);

  const emitScan = useCallback(
    (raw: string) => {
      if (disabled) return;
      const cleaned = raw.trim();
      if (!cleaned) return;

      // Duplicate scan protection (1.5 seconds debounce for identical code)
      const now = Date.now();
      if (lastScanRef.current.code === cleaned && now - lastScanRef.current.time < 1500) {
        return;
      }
      lastScanRef.current = { code: cleaned, time: now };
      onScan(cleaned);
    },
    [disabled, onScan]
  );

  // Global USB Barcode Scanner listener (captures rapid keyboard-wedge input ending in Enter)
  useEffect(() => {
    if (mode !== "usb") return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }

      if (e.key === "Enter" && usbBufferRef.current.length >= 4) {
        const scanned = usbBufferRef.current;
        usbBufferRef.current = "";
        emitScan(scanned);
        return;
      }

      if (e.key.length === 1) {
        usbBufferRef.current += e.key;
        if (usbTimerRef.current) clearTimeout(usbTimerRef.current);
        usbTimerRef.current = setTimeout(() => {
          usbBufferRef.current = "";
        }, 120);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mode, emitScan]);

  // Webcam / Mobile Camera QR & Barcode scanner
  useEffect(() => {
    if (mode !== "camera") return;

    const scanner = new Html5QrcodeScanner(
      "bpcit-camera-reader",
      { fps: 10, qrbox: { width: 250, height: 180 } },
      false
    );

    scanner.render(
      (decodedText) => emitScan(decodedText),
      () => {
        // Ignore per-frame decode misses
      }
    );

    return () => {
      scanner.clear().catch(() => {});
    };
  }, [mode, emitScan]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    emitScan(manualCode);
    setManualCode("");
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ScanBarcode className="h-5 w-5 text-navy-700 dark:text-blue-400" />
          <h3 className="text-base font-semibold">{scannerTitle}</h3>
        </div>

        <div className="flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setMode("usb")}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              mode === "usb"
                ? "bg-navy-800 text-white"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" />
            USB / Manual
          </button>
          <button
            type="button"
            onClick={() => setMode("camera")}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              mode === "camera"
                ? "bg-navy-800 text-white"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            Camera Scan
          </button>
        </div>
      </div>

      {mode === "usb" ? (
        <div className="space-y-3">
          <div className="rounded-lg border border-dashed border-navy-300 bg-navy-50/50 p-4 text-center text-xs text-navy-900 dark:border-navy-800 dark:bg-navy-950/40 dark:text-blue-200">
            {scannerHint}
          </div>
          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder={inputPlaceholder}
              className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="submit"
              disabled={disabled}
              className="rounded-lg bg-navy-800 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-700 disabled:opacity-50"
            >
              Identify
            </button>
          </form>
        </div>
      ) : (
        <div>
          <div id="bpcit-camera-reader" className="mx-auto max-w-md overflow-hidden rounded-lg" />
          <button
            type="button"
            onClick={() => setMode("usb")}
            className="mt-3 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700"
          >
            <XCircle className="h-3.5 w-3.5" />
            Close camera
          </button>
        </div>
      )}
    </div>
  );
}
