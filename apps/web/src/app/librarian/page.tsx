"use client";

import React, { useEffect, useState, useCallback } from "react";
import { BookOpen, Layers, CheckCircle, ArrowUpRight, UserCheck, AlertCircle } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";

interface LibrarianDashboardData {
  totalCatalogTitles: number;
  totalPhysicalCopies: number;
  availableCopies: number;
  issuedCopies: number;
  pendingApprovalsCount: number;
  overdueTransactionsCount: number;
  pendingReservationsCount: number;
  recentTransactions: Array<{
    id: string;
    receiptCode: string;
    issueDate: string;
    dueDate: string;
    status: string;
    borrower: { fullName: string; email: string };
    copy: { copyCode: string; catalog: { title: string } };
  }>;
}

interface PendingStudent {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
  studentProfile?: {
    studentCode: string;
    enrollmentNumber: string;
    department?: { code: string };
    semester?: { name: string };
  };
}

export default function LibrarianDashboardPage() {
  const [data, setData] = useState<LibrarianDashboardData | null>(null);
  const [pendingStudents, setPendingStudents] = useState<PendingStudent[]>([]);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [dashRes, pendingRes] = await Promise.all([
        apiFetch<LibrarianDashboardData>("/dashboard/librarian"),
        apiFetch<PendingStudent[]>("/users/pending"),
      ]);
      setData(dashRes.data);
      setPendingStudents(pendingRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load librarian dashboard");
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleApprove = async (userId: string) => {
    setApprovingId(userId);
    try {
      await apiFetch(`/users/${userId}/approve`, { method: "PATCH" });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval failed");
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <PortalLayout allowedRoles={["LIBRARIAN", "ADMIN", "SUPER_ADMIN"]} portalTitle="Librarian Portal">
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Librarian Operations Dashboard
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Live inventory, circulation, and student approval queue
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="Catalog Titles"
            value={data ? String(data.totalCatalogTitles) : "—"}
            icon={<BookOpen className="h-5 w-5 text-navy-700 dark:text-blue-400" />}
          />
          <MetricCard
            label="Physical Copies (Avail / Total)"
            value={data ? `${data.availableCopies} / ${data.totalPhysicalCopies}` : "—"}
            icon={<Layers className="h-5 w-5 text-emerald-600" />}
          />
          <MetricCard
            label="Currently Issued"
            value={data ? String(data.issuedCopies) : "—"}
            icon={<ArrowUpRight className="h-5 w-5 text-amber-600" />}
          />
          <MetricCard
            label="Overdue Books"
            value={data ? String(data.overdueTransactionsCount) : "—"}
            icon={<AlertCircle className="h-5 w-5 text-red-600" />}
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Pending Student Approvals */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-semibold">
                <UserCheck className="h-4 w-4 text-navy-700 dark:text-blue-400" />
                Pending Student Approvals ({pendingStudents.length})
              </h3>
            </div>
            {pendingStudents.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                All student registrations are up to date.
              </p>
            ) : (
              <div className="space-y-3">
                {pendingStudents.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 p-3 dark:border-slate-800"
                  >
                    <div>
                      <p className="text-sm font-semibold">{s.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {s.studentProfile?.enrollmentNumber} • {s.studentProfile?.department?.code} •{" "}
                        {s.email}
                      </p>
                    </div>
                    <button
                      onClick={() => handleApprove(s.id)}
                      disabled={approvingId === s.id}
                      className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle className="h-3.5 w-3.5" />
                      {approvingId === s.id ? "Approving..." : "Approve"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Circulation */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-4 text-base font-semibold">Recent Circulation Activity</h3>
            {!data || data.recentTransactions.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">No circulation records yet.</p>
            ) : (
              <div className="space-y-3">
                {data.recentTransactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 p-3 text-sm dark:border-slate-800"
                  >
                    <div>
                      <p className="font-medium">{tx.copy.catalog.title}</p>
                      <p className="text-xs text-slate-500">
                        {tx.copy.copyCode} → {tx.borrower.fullName}
                      </p>
                    </div>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold dark:bg-slate-800">
                      {tx.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </PortalLayout>
  );
}

function MetricCard({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
        {icon}
      </div>
      <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
    </div>
  );
}
