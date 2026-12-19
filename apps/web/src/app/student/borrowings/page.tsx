"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ArrowLeftRight, RefreshCw } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";

interface BorrowItem {
  id: string;
  receiptCode: string;
  issueDate: string;
  dueDate: string;
  renewalCount: number;
  status: string;
  copy: { copyCode: string; catalog: { title: string; catalogCode: string } };
  returnTransaction?: { returnDate: string; receiptCode: string } | null;
}

export default function StudentBorrowingsPage() {
  const [items, setItems] = useState<BorrowItem[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiFetch<BorrowItem[]>("/circulation");
    setItems(res.data);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleRenew = async (id: string) => {
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/circulation/${id}/renew`, { method: "POST" });
      setMsg("Book renewed successfully!");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Renewal failed");
    }
  };

  return (
    <PortalLayout allowedRoles={["STUDENT", "FACULTY"]} portalTitle="Student Portal">
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <ArrowLeftRight className="h-6 w-6 text-navy-700 dark:text-blue-400" />
          <h2 className="text-xl font-bold">My Borrowings & History</h2>
        </div>

        {msg && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{msg}</p>}
        {err && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</p>}

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
              <tr>
                <th className="px-4 py-3">Book Title</th>
                <th className="px-4 py-3">Copy ID</th>
                <th className="px-4 py-3">Issued</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No borrowing history found.
                  </td>
                </tr>
              ) : (
                items.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-4 py-3 font-semibold">{tx.copy.catalog.title}</td>
                    <td className="px-4 py-3 font-mono text-xs">{tx.copy.copyCode}</td>
                    <td className="px-4 py-3 text-xs">
                      {new Date(tx.issueDate).toLocaleDateString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {new Date(tx.dueDate).toLocaleDateString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">{tx.status}</td>
                    <td className="px-4 py-3 text-right">
                      {tx.status === "ACTIVE" && (
                        <button
                          onClick={() => handleRenew(tx.id)}
                          className="inline-flex items-center gap-1 rounded bg-navy-800 px-3 py-1 text-xs font-semibold text-white hover:bg-navy-700"
                        >
                          <RefreshCw className="h-3 w-3" /> Renew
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
