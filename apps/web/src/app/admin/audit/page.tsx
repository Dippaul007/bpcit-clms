"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, Download, BarChart3 } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";

interface AnalyticsOverview {
  inventory: {
    totalBooks: number;
    totalCopies: number;
    availableCopies: number;
    issuedCopies: number;
    damagedCopies: number;
    lostCopies: number;
  };
  circulation: {
    totalStudents: number;
    activeBorrowers: number;
    overdueBooks: number;
    totalFineCollectedInr: number;
  };
  departmentUsage: Array<{ code: string; name: string; bookTitles: number; students: number }>;
  popularBooks: Array<{ catalogCode: string; title: string; borrowCount: number }>;
}

export default function AdminAuditAndReportsPage() {
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);

  useEffect(() => {
    apiFetch<AnalyticsOverview>("/analytics/overview")
      .then((res) => setAnalytics(res.data))
      .catch(() => {});
  }, []);

  const downloadReport = async (format: "csv" | "xlsx" | "pdf") => {
    const token = sessionStorage.getItem("bpcit_access_token");
    const base = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";
    const res = await fetch(`${base}/analytics/export?format=${format}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bpcit-library-inventory.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PortalLayout allowedRoles={["SUPER_ADMIN", "ADMIN"]} portalTitle="Super Admin Portal">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-navy-700 dark:text-blue-400" />
            <h2 className="text-xl font-bold">Analytics, Reports & Exports</h2>
          </div>

          <div className="flex gap-2">
            {(["csv", "xlsx", "pdf"] as const).map((fmt) => (
              <button
                key={fmt}
                onClick={() => downloadReport(fmt)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold uppercase hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Export {fmt}
              </button>
            ))}
          </div>
        </div>

        {analytics && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-3 flex items-center gap-2 font-semibold">
                <BarChart3 className="h-4 w-4 text-navy-700" /> Department-Wise Collection
              </h3>
              <div className="space-y-2.5 text-sm">
                {analytics.departmentUsage.map((d) => (
                  <div key={d.code} className="flex items-center justify-between">
                    <span>
                      {d.name} ({d.code})
                    </span>
                    <span className="font-mono text-xs text-slate-500">
                      {d.bookTitles} titles • {d.students} students
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-3 font-semibold">Most Popular Books</h3>
              <div className="space-y-2.5 text-sm">
                {analytics.popularBooks.map((b) => (
                  <div key={b.catalogCode} className="flex items-center justify-between">
                    <span className="truncate pr-3">{b.title}</span>
                    <span className="rounded bg-navy-50 px-2 py-0.5 font-mono text-xs font-semibold text-navy-800 dark:bg-navy-900 dark:text-blue-200">
                      {b.borrowCount} borrows
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
