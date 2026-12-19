"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Printer } from "lucide-react";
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
  const [data, setData] = useState<{ title: string; catalogCode: string; labels: LabelItem[] } | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ title: string; catalogCode: string; labels: LabelItem[] }>(
      `/scanner/labels/${params.catalogId}`
    )
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message));
  }, [params.catalogId]);

  if (error) return <div className="p-8 text-red-600">{error}</div>;
  if (!data) return <div className="p-8 text-slate-500">Generating barcode & QR labels...</div>;

  return (
    <div className="min-h-screen bg-white p-6 text-slate-900">
      <div className="mb-6 flex items-center justify-between border-b pb-4 print:hidden">
        <div>
          <h1 className="text-lg font-bold">BPCIT Central Library — Printable Book Labels</h1>
          <p className="text-xs text-slate-500">
            {data.title} ({data.catalogCode}) • {data.labels.length} copies
          </p>
        </div>
        <button
          onClick={() => window.print()}
          className="flex items-center gap-2 rounded-lg bg-navy-800 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-700"
        >
          <Printer className="h-4 w-4" />
          Print Labels
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3">
        {data.labels.map((label) => (
          <div
            key={label.copyId}
            className="flex items-center justify-between rounded-lg border border-slate-300 p-3 break-inside-avoid"
          >
            <div className="min-w-0 flex-1 pr-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                BPCIT Central Library
              </p>
              <p className="truncate text-xs font-bold">{label.title}</p>
              <p className="text-[10px] text-slate-600">Shelf: {label.shelfCode}</p>
              <div
                className="mt-2 max-w-[180px]"
                dangerouslySetInnerHTML={{ __html: label.barcodeSvg }}
              />
            </div>
            <img
              src={label.qrDataUrl}
              alt={`QR ${label.copyCode}`}
              className="h-20 w-20 shrink-0"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
