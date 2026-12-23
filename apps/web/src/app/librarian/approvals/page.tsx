"use client";

import React, { useEffect, useState, useCallback } from "react";
import { UserCheck, CheckCircle, XCircle, AlertCircle } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";

interface PendingUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  role?: { name: string };
  studentProfile?: {
    studentCode: string;
    enrollmentNumber: string;
    department?: { code: string; name: string };
    semester?: { name: string };
  } | null;
  librarianProfile?: {
    employeeCode: string;
    designation: string;
  } | null;
}

export default function LibrarianApprovalsPage() {
  const [requests, setRequests] = useState<PendingUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<PendingUser[]>("/users/pending");
      setRequests(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load pending registrations.");
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAction = async (id: string, action: "approve" | "reject") => {
    setError(null);
    setActionMsg(null);
    try {
      const res = await apiFetch(`/users/${id}/${action}`, {
        method: "PATCH",
        ...(action === "reject" ? { body: JSON.stringify({}) } : {}),
      });
      setActionMsg(res.message);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${action} registration.`);
    }
  };

  return (
    <PortalLayout
      allowedRoles={["LIBRARIAN", "ADMIN", "SUPER_ADMIN"]}
      portalTitle="Registration Approvals"
    >
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <UserCheck className="h-6 w-6 text-navy-700 dark:text-blue-400" />
          <h2 className="text-xl font-bold">Pending Registration Approvals</h2>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {actionMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
            {actionMsg}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading queue...</p>
          ) : requests.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No pending registration approvals available for your role.
            </p>
          ) : (
            <div className="space-y-3">
              {requests.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4 dark:border-slate-800"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold">{s.fullName}</p>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {s.role?.name || "STUDENT"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {s.studentProfile
                        ? `${s.studentProfile.enrollmentNumber} • ${s.studentProfile.department?.name || ""} (${s.studentProfile.semester?.name || ""}) • `
                        : s.librarianProfile
                        ? `${s.librarianProfile.employeeCode} • ${s.librarianProfile.designation} • `
                        : ""}
                      {s.email}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleAction(s.id, "approve")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle className="h-4 w-4" /> Approve
                    </button>
                    <button
                      onClick={() => handleAction(s.id, "reject")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
                    >
                      <XCircle className="h-4 w-4" /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </PortalLayout>
  );
}
