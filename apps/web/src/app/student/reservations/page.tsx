"use client";

import React, { useEffect, useState, useCallback } from "react";
import { BookmarkCheck, XCircle } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";

interface ReservationItem {
  id: string;
  queuePos: number;
  status: string;
  createdAt: string;
  catalog: { id: string; title: string; catalogCode: string };
}

interface BookOption {
  id: string;
  catalogCode: string;
  title: string;
}

export default function StudentReservationsPage() {
  const [items, setItems] = useState<ReservationItem[]>([]);
  const [books, setBooks] = useState<BookOption[]>([]);
  const [selectedBookId, setSelectedBookId] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [resvRes, booksRes] = await Promise.all([
      apiFetch<ReservationItem[]>("/reservations"),
      apiFetch<BookOption[]>("/books?limit=50"),
    ]);
    setItems(resvRes.data);
    setBooks(booksRes.data);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleReserve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBookId) return;
    setErr(null);
    try {
      await apiFetch("/reservations", {
        method: "POST",
        body: JSON.stringify({ catalogId: selectedBookId }),
      });
      setSelectedBookId("");
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to reserve book");
    }
  };

  const handleCancel = async (id: string) => {
    await apiFetch(`/reservations/${id}/cancel`, { method: "PATCH" });
    await load();
  };

  return (
    <PortalLayout allowedRoles={["STUDENT", "FACULTY"]} portalTitle="Student Portal">
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <BookmarkCheck className="h-6 w-6 text-navy-700 dark:text-blue-400" />
          <h2 className="text-xl font-bold">My Book Reservations</h2>
        </div>

        <form
          onSubmit={handleReserve}
          className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:flex-row"
        >
          <select
            value={selectedBookId}
            onChange={(e) => setSelectedBookId(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="">Select a book from catalog to reserve...</option>
            {books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.catalogCode} — {b.title}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded-lg bg-navy-800 px-5 py-2 text-sm font-semibold text-white hover:bg-navy-700"
          >
            Reserve Book
          </button>
        </form>

        {err && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</p>}

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
              <tr>
                <th className="px-4 py-3">Book</th>
                <th className="px-4 py-3">Queue #</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    No active reservations.
                  </td>
                </tr>
              ) : (
                items.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-semibold">{r.catalog.title}</td>
                    <td className="px-4 py-3 font-mono">#{r.queuePos}</td>
                    <td className="px-4 py-3 text-xs font-semibold">{r.status}</td>
                    <td className="px-4 py-3 text-right">
                      {(r.status === "PENDING" || r.status === "APPROVED") && (
                        <button
                          onClick={() => handleCancel(r.id)}
                          className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-xs text-red-600 hover:bg-red-50"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Cancel
                        </button>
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
