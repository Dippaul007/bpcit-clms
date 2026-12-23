"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Check, X, BookmarkCheck } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";

interface ReservationItem {
  id: string;
  queuePos: number;
  status: string;
  createdAt: string;
  catalog: { title: string; catalogCode: string };
  user: {
    fullName: string;
    email: string;
    studentProfile?: { studentCode: string; enrollmentNumber: string } | null;
  };
}

export default function LibrarianReservationsPage() {
  const [items, setItems] = useState<ReservationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<ReservationItem[]>("/reservations");
      setItems(res.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAction = async (id: string, action: "approve" | "reject") => {
    await apiFetch(`/reservations/${id}/${action}`, { method: "PATCH" });
    await load();
  };

  return (
    <PortalLayout allowedRoles={["LIBRARIAN", "ADMIN", "SUPER_ADMIN"]} portalTitle="Librarian Portal">
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <BookmarkCheck className="h-6 w-6 text-navy-700 dark:text-blue-400" />
          <h2 className="text-xl font-bold">Book Reservations Queue</h2>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
              <tr>
                <th className="px-4 py-3">Queue #</th>
                <th className="px-4 py-3">Book Title</th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Loading reservations...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No reservations found.
                  </td>
                </tr>
              ) : (
                items.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono font-bold">#{r.queuePos}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{r.catalog.title}</p>
                      <p className="font-mono text-xs text-slate-500">{r.catalog.catalogCode}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{r.user.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {r.user.studentProfile?.studentCode ?? r.user.email}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold dark:bg-slate-800">
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {r.status === "PENDING" && (
                        <div className="inline-flex gap-2">
                          <button
                            onClick={() => handleAction(r.id, "approve")}
                            className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <Check className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            onClick={() => handleAction(r.id, "reject")}
                            className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </PortalLayout>
  );
}
