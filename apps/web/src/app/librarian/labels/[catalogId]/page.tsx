"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Printer, ArrowLeft, Download, AlertCircle, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface LabelItem {
  copyId: string;
  copyCode: string;
  catalogCode: string;
  title: string;
  shelfCode: string;
  barcodeSvg: string;
  qrDataUrl: string;
}

export default function PrintableLabelsPage() {
  const params = useParams<{ catalogId: string }>();
  const router = useRouter();
  const [data, setData] = useState<{ title: string; catalogCode: string; labels: LabelItem[] } | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.catalogId) return;
    apiFetch<{ title: string; catalogCode: string; labels: LabelItem[] }>(
      `/scanner/labels/${params.catalogId}`
    )
      .then((res) => setData(res.data))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Failed to generate barcode labels")
      );
  }, [params.catalogId]);

  const downloadBarcodeSvg = (label: LabelItem) => {
    const blob = new Blob([label.barcodeSvg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${label.copyCode}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (error) {
    return (
      <div className="min-h-screen bg-white p-8 text-slate-900">
        <div className="mx-auto max-w-lg rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Could not generate barcode labels</p>
              <p className="mt-1 text-xs">{error}</p>
            </div>
          </div>
          <button
            onClick={() => router.back()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Go Back
          </button>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 bg-white p-8 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Generating Code 128 barcode &amp; QR labels...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white p-6 text-slate-900">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b pb-4 print:hidden">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.back()}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
            aria-label="Go back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-lg font-bold">BPCIT Central Library — Book Barcode Labels</h1>
            <p className="text-xs text-slate-500">
              {data.title} ({data.catalogCode}) • {data.labels.length} physical cop{data.labels.length === 1 ? "y" : "ies"}
            </p>
          </div>
        </div>
        <button
          onClick={() => window.print()}
          className="flex items-center gap-2 rounded-lg bg-navy-800 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-700"
        >
          <Printer className="h-4 w-4" />
          Print All Labels
        </button>
      </div>

      {data.labels.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-10 text-center text-sm text-slate-500">
          No active physical copies exist for this book yet. Add copies first to generate barcodes.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3">
          {data.labels.map((label) => (
            <div
              key={label.copyId}
              className="flex flex-col justify-between rounded-lg border border-slate-300 bg-white p-3.5 break-inside-avoid"
            >
              {/* Book name above the barcode */}
              <div className="text-center">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  BPCIT Central Library
                </p>
                <p className="truncate text-xs font-bold text-slate-900" title={label.title}>
                  {label.title}
                </p>
                <p className="text-[10px] text-slate-500">Shelf: {label.shelfCode}</p>
              </div>

              {/* Scannable Code 128 barcode in the middle */}
              <div
                className="my-2 flex items-center justify-center overflow-hidden [&_svg]:mx-auto [&_svg]:h-14 [&_svg]:w-auto [&_svg]:max-w-full"
                dangerouslySetInnerHTML={{ __html: label.barcodeSvg }}
              />

              {/* Unique Book ID below the barcode + Download action */}
              <div className="flex items-center justify-between border-t border-dashed border-slate-200 pt-2">
                <span className="font-mono text-xs font-bold text-slate-900">
                  {label.copyCode}
                </span>
                <button
                  type="button"
                  onClick={() => downloadBarcodeSvg(label)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 print:hidden"
                >
                  <Download className="h-3 w-3" />
                  SVG
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
