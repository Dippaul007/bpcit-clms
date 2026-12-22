"use client";

import React, { useEffect, useState } from "react";
import { BookOpen, Clock, AlertTriangle, IndianRupee, BookmarkCheck, Megaphone, IdCard } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { StudentIdCard } from "@/components/StudentIdCard";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";

interface StudentDashboardData {
  borrowedCount: number;
  dueSoonCount: number;
  overdueCount: number;
  outstandingFinesInr: number;
  activeReservationsCount: number;
  recentBorrows: Array<{
    id: string;
    receiptCode: string;
    issueDate: string;
    dueDate: string;
    status: string;
    copy: { copyCode: string; catalog: { title: string; catalogCode: string } };
  }>;
  announcements: Array<{
    id: string;
    title: string;
    content: string;
    isPinned: boolean;
    publishedAt: string;
  }>;
}

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showIdCard, setShowIdCard] = useState(false);

  useEffect(() => {
    apiFetch<StudentDashboardData>("/dashboard/student")
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message));
  }, []);

  const sp = user?.studentProfile;

  return (
    <PortalLayout allowedRoles={["STUDENT", "FACULTY"]} portalTitle="Student Portal">
      <div className="space-y-6">
        {/* Student Identity Banner */}
        <div className="rounded-xl bg-gradient-to-r from-navy-900 to-navy-700 p-6 text-white shadow-sm">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-bold">{user?.fullName}</h2>
              {sp && (
                <>
                  <p className="mt-0.5 font-mono text-sm font-semibold tracking-wide text-blue-100">
                    {sp.enrollmentNumber}
                  </p>
                  <p className="mt-1 text-xs text-blue-100/90">
                    {sp.department?.name} • {sp.semester?.name} ({sp.academicYear})
                  </p>
                </>
              )}
            </div>
            {sp && (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowIdCard((prev) => !prev)}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
                >
                  <IdCard className="h-4 w-4" />
                  {showIdCard ? "Hide Library ID Card" : "View Library ID Card"}
                </button>
                <div className="rounded-lg bg-white/10 px-4 py-2 text-right backdrop-blur-sm">
                  <p className="text-xs text-blue-200">Borrow Limit</p>
                  <p className="text-lg font-bold">
                    {data?.borrowedCount ?? 0} / {sp.maxBorrowLimit} Books
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {showIdCard && sp && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
            <StudentIdCard studentId="me" />
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* KPI Widgets */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            title="Currently Borrowed"
            value={data ? String(data.borrowedCount) : "—"}
            icon={<BookOpen className="h-5 w-5 text-navy-700 dark:text-blue-400" />}
          />
          <StatCard
            title="Due Soon (3 Days)"
            value={data ? String(data.dueSoonCount) : "—"}
            icon={<Clock className="h-5 w-5 text-amber-600" />}
          />
          <StatCard
            title="Overdue Books"
            value={data ? String(data.overdueCount) : "—"}
            icon={<AlertTriangle className="h-5 w-5 text-red-600" />}
          />
          <StatCard
            title="Outstanding Fines"
            value={data ? `₹${data.outstandingFinesInr.toFixed(2)}` : "—"}
            icon={<IndianRupee className="h-5 w-5 text-emerald-600" />}
          />
          <StatCard
            title="Active Reservations"
            value={data ? String(data.activeReservationsCount) : "—"}
            icon={<BookmarkCheck className="h-5 w-5 text-indigo-600" />}
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Recent Borrowed Books */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
            <h3 className="mb-4 text-base font-semibold text-slate-900 dark:text-white">
              Recently Borrowed Books
            </h3>
            {!data || data.recentBorrows.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No borrowing records yet. Visit the Book Catalog to reserve or borrow books.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-4">Book Title</th>
                      <th className="py-2 pr-4">Copy ID</th>
                      <th className="py-2 pr-4">Due Date</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.recentBorrows.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-3 pr-4 font-medium">{tx.copy.catalog.title}</td>
                        <td className="py-3 pr-4 font-mono text-xs">{tx.copy.copyCode}</td>
                        <td className="py-3 pr-4">{new Date(tx.dueDate).toLocaleDateString("en-IN")}</td>
                        <td className="py-3">
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium dark:bg-slate-800">
                            {tx.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Library Announcements */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-navy-700 dark:text-blue-400" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Library Announcements
              </h3>
            </div>
            {!data || data.announcements.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">No announcements at this time.</p>
            ) : (
              <div className="space-y-3">
                {data.announcements.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <p className="text-sm font-semibold">{a.title}</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{a.content}</p>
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

function StatCard({ title, value, icon }: { title: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{title}</span>
        {icon}
      </div>
      <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
    </div>
  );
}
