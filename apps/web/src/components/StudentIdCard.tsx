"use client";

import React, { useEffect, useState } from "react";
import { Library, Printer, Loader2, AlertCircle } from "lucide-react";
import { apiFetch } from "@/lib/api";

export interface StudentIdCardData {
  institutionName: string;
  cardTitle: string;
  studentId: string;
  userId: string;
  fullName: string;
  enrollmentNumber: string;
  studentCode: string;
  department: { code: string; name: string };
  course: { code: string; name: string };
  currentSemester: { number: number; name: string };
  admissionYear: number | null;
  admissionSemester: number | null;
  classRollNumber: string | null;
  academicYear: string;
  barcodeSvg: string;
}

export function StudentIdCard({ studentId = "me" }: { studentId?: string }) {
  const [card, setCard] = useState<StudentIdCardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    apiFetch<StudentIdCardData>(`/scanner/student-card/${encodeURIComponent(studentId)}`)
      .then((res) => setCard(res.data))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load ID card"))
      .finally(() => setLoading(false));
  }, [studentId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading library ID card...
      </div>
    );
  }

  if (error || !card) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{error || "Unable to load student ID card."}</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="mx-auto max-w-md overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-md print:border-black print:shadow-none">
        {/* Header */}
        <div className="flex items-center gap-3 bg-navy-900 px-5 py-4 text-white">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/15">
            <Library className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-blue-200">
              {card.institutionName}
            </p>
            <h3 className="text-sm font-bold">{card.cardTitle}</h3>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 text-slate-900">
          <div className="mb-4 text-center">
            <p className="text-lg font-bold text-slate-900">{card.fullName}</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-navy-800">
              {card.enrollmentNumber}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-slate-50 p-3 text-xs">
            <div>
              <span className="block text-slate-500">Department</span>
              <span className="font-semibold">{card.department.code} — {card.department.name}</span>
            </div>
            <div>
              <span className="block text-slate-500">Batch / Admission</span>
              <span className="font-semibold">
                {card.admissionYear ? card.admissionYear : card.academicYear}
                {card.admissionSemester ? ` (Sem ${String(card.admissionSemester).padStart(2, "0")})` : ""}
              </span>
            </div>
            <div>
              <span className="block text-slate-500">Class Roll</span>
              <span className="font-mono font-semibold">{card.classRollNumber || "—"}</span>
            </div>
            <div>
              <span className="block text-slate-500">Current Semester</span>
              <span className="font-semibold">{card.currentSemester.name}</span>
            </div>
          </div>

          {/* Code 128 Barcode */}
          <div className="mt-4 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-3 py-3">
            <div
              className="max-w-full overflow-hidden [&_svg]:mx-auto [&_svg]:h-16 [&_svg]:w-auto"
              dangerouslySetInnerHTML={{ __html: card.barcodeSvg }}
            />
          </div>
        </div>
      </div>

      <div className="flex justify-center print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg bg-navy-800 px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-700"
        >
          <Printer className="h-4 w-4" />
          Print Library ID Card
        </button>
      </div>
    </div>
  );
}
