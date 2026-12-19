"use client";

import React, { useEffect, useState, useCallback } from "react";
import { UserCheck, CheckCircle } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";

interface PendingStudent {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  studentProfile?: {
    studentCode: string;
    enrollmentNumber: string;
    department?: { code: string; name: string };
    semester?: { name: string };
  };
}

export default function LibrarianApprovalsPage() {
  const [students, setStudents] = useState<PendingStudent[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<PendingStudent[]>("/users/pending");
      setStudents(res.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const approve = async (id: string) => {
    await apiFetch(`/users/${id}/approve`, { method: "PATCH" });
    await load();
  };

  return (
    <PortalLayout allowedRoles={["LIBRARIAN", "SUPER_ADMIN"]} portalTitle="Librarian Portal">
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <UserCheck className="h-6 w-6 text-navy-700 dark:text-blue-400" />
          <h2 className="text-xl font-bold">Student Registration Approvals</h2>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading queue...</p>
          ) : students.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No pending student approvals.</p>
          ) : (
            <div className="space-y-3">
              {students.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4 dark:border-slate-800"
                >
                  <div>
                    <p className="font-semibold">{s.fullName}</p>
                    <p className="text-xs text-slate-500">
                      {s.studentProfile?.enrollmentNumber} • {s.studentProfile?.department?.name} (
                      {s.studentProfile?.semester?.name}) • {s.email}
                    </p>
                  </div>
                  <button
                    onClick={() => approve(s.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle className="h-4 w-4" /> Approve Account
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </PortalLayout>
  );
}
