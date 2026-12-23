"use client";

import React, { useEffect, useState } from "react";
import { Users, BookOpen, IndianRupee, ShieldAlert, Activity } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";

interface AdminDashboardData {
  totalUsers: number;
  activeStudents: number;
  activeLibrarians: number;
  pendingApprovals: number;
  totalCatalogTitles: number;
  totalPhysicalCopies: number;
  totalFinesCollectedInr: number;
  recentAuditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    createdAt: string;
    actor?: { fullName: string; email: string } | null;
  }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<AdminDashboardData>("/dashboard/admin")
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <PortalLayout allowedRoles={["SUPER_ADMIN", "ADMIN"]} portalTitle="Super Admin Portal">
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Super Admin Control Center
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            System-wide governance, policies, security audit logs, and analytics for BPCIT
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <AdminMetric
            label="Active Students / Total Users"
            value={data ? `${data.activeStudents} / ${data.totalUsers}` : "—"}
            icon={<Users className="h-5 w-5 text-navy-700 dark:text-blue-400" />}
          />
          <AdminMetric
            label="Books (Titles / Copies)"
            value={data ? `${data.totalCatalogTitles} / ${data.totalPhysicalCopies}` : "—"}
            icon={<BookOpen className="h-5 w-5 text-indigo-600" />}
          />
          <AdminMetric
            label="Total Fines Collected"
            value={data ? `₹${data.totalFinesCollectedInr.toFixed(2)}` : "—"}
            icon={<IndianRupee className="h-5 w-5 text-emerald-600" />}
          />
          <AdminMetric
            label="Pending Approvals"
            value={data ? String(data.pendingApprovals) : "—"}
            icon={<ShieldAlert className="h-5 w-5 text-amber-600" />}
          />
        </div>

        {/* Security Audit Log Feed */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center gap-2">
            <Activity className="h-4 w-4 text-navy-700 dark:text-blue-400" />
            <h3 className="text-base font-semibold">Recent Security & System Audit Logs</h3>
          </div>
          {!data || data.recentAuditLogs.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No audit events recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2 pr-4">Action</th>
                    <th className="py-2 pr-4">Entity</th>
                    <th className="py-2 pr-4">Actor</th>
                    <th className="py-2">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.recentAuditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-navy-700 dark:text-blue-400">
                        {log.action}
                      </td>
                      <td className="py-2.5 pr-4">{log.entityType}</td>
                      <td className="py-2.5 pr-4">{log.actor?.fullName ?? "System"}</td>
                      <td className="py-2.5 text-xs text-slate-500">
                        {new Date(log.createdAt).toLocaleString("en-IN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </PortalLayout>
  );
}

function AdminMetric({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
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
