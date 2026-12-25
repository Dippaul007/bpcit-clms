"use client";

import React, { useEffect, useState, useCallback } from "react";
import { BookOpen, Layers, CheckCircle, ArrowUpRight, UserCheck, AlertCircle, Megaphone, Trash2, Calendar } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

interface LibrarianDashboardData {
  totalCatalogTitles: number;
  totalPhysicalCopies: number;
  availableCopies: number;
  issuedCopies: number;
  pendingApprovalsCount: number;
  overdueTransactionsCount: number;
  pendingReservationsCount: number;
  announcements?: Array<{ id: string; title: string; content: string; isPinned: boolean; publishedAt: string }>;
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

interface HolidayRow {
  id: string;
  date: string;
  name: string;
}

export default function LibrarianDashboardPage() {
  const { user } = useAuth();
  const canDeleteHolidays = Boolean(
    user &&
      (user.role === "SUPER_ADMIN" ||
        user.role === "ADMIN" ||
        (user.role === "LIBRARIAN" &&
          user.librarianProfile?.designation &&
          /chief/i.test(user.librarianProfile.designation)))
  );
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [deletingHolidayId, setDeletingHolidayId] = useState<string | null>(null);
  const [data, setData] = useState<LibrarianDashboardData | null>(null);
  const [pendingStudents, setPendingStudents] = useState<PendingStudent[]>([]);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [dashRes, pendingRes, holidayRes] = await Promise.all([
        apiFetch<LibrarianDashboardData>("/dashboard/librarian"),
        apiFetch<PendingStudent[]>("/users/pending"),
        apiFetch<HolidayRow[]>("/settings/holidays").catch(() => ({ data: [] as HolidayRow[] })),
      ]);
      setData(dashRes.data);
      setPendingStudents(pendingRes.data);
      setHolidays(holidayRes.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load librarian dashboard");
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDeleteHoliday = async (holiday: HolidayRow) => {
    if (!window.confirm(`Delete holiday "${holiday.name}"?`)) return;
    setDeletingHolidayId(holiday.id);
    setError(null);
    try {
      await apiFetch(`/settings/holidays/${holiday.id}`, { method: "DELETE" });
      setHolidays((prev) => prev.filter((h) => h.id !== holiday.id));
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete holiday.");
    } finally {
      setDeletingHolidayId(null);
    }
  };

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

        {/* Library Announcements */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-navy-700 dark:text-blue-400" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Library Announcements &amp; Holidays
            </h3>
          </div>
          {!data?.announcements || data.announcements.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No announcements at this time.</p>
          ) : (
            <div className="space-y-3">
              {data.announcements.map((a) => (
                <div
                  key={a.id}
                  className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{a.title}</p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{a.content}</p>
                </div>
              ))}
            </div>
          )}

          {holidays.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <Calendar className="h-3.5 w-3.5" />
                Scheduled Library Holidays
              </div>
              <ul className="divide-y text-sm dark:divide-slate-800">
                {holidays.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="font-medium text-slate-900 dark:text-white">{h.name}</span>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs text-slate-500">
                        {new Date(h.date).toLocaleDateString("en-IN")}
                      </span>
                      {canDeleteHolidays && (
                        <button
                          type="button"
                          onClick={() => handleDeleteHoliday(h)}
                          disabled={deletingHolidayId === h.id}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {deletingHolidayId === h.id ? "Deleting..." : "Delete"}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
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
