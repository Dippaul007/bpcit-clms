"use client";

import React, { useEffect, useState, useCallback } from "react";
import { IndianRupee, CheckCircle2 } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";

interface FineItem {
  id: string;
  type: string;
  amount: string;
  paidAmount: string;
  status: string;
  reason: string;
  user: {
    fullName: string;
    email: string;
    studentProfile?: { studentCode: string } | null;
  };
}

export default function LibrarianFinesPage() {
  const [fines, setFines] = useState<FineItem[]>([]);
  const [payTarget, setPayTarget] = useState<FineItem | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiFetch<FineItem[]>("/fines");
    setFines(res.data);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const res = await apiFetch(`/fines/${payTarget.id}/payments`, {
      method: "POST",
      body: JSON.stringify({ amount: Number(payAmount), method }),
    });
    setMessage(res.message);
    setPayTarget(null);
    setPayAmount("");
    await load();
  };

  return (
    <PortalLayout allowedRoles={["LIBRARIAN", "ADMIN", "SUPER_ADMIN"]} portalTitle="Librarian Portal">
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <IndianRupee className="h-6 w-6 text-navy-700 dark:text-blue-400" />
          <h2 className="text-xl font-bold">Fines & Payment Collection</h2>
        </div>

        {message && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            {message}
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
              <tr>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Total / Paid</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {fines.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No fine records found.
                  </td>
                </tr>
              ) : (
                fines.map((f) => {
                  const balance = Number(f.amount) - Number(f.paidAmount);
                  return (
                    <tr key={f.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{f.user.fullName}</p>
                        <p className="text-xs text-slate-500">
                          {f.user.studentProfile?.studentCode ?? f.user.email}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">{f.reason}</td>
                      <td className="px-4 py-3 font-mono text-xs">
                        ₹{Number(f.amount).toFixed(2)} / ₹{Number(f.paidAmount).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">{f.status}</td>
                      <td className="px-4 py-3 text-right">
                        {balance > 0 && f.status !== "WAIVED" && (
                          <button
                            onClick={() => {
                              setPayTarget(f);
                              setPayAmount(balance.toFixed(2));
                            }}
                            className="rounded bg-navy-800 px-3 py-1 text-xs font-semibold text-white hover:bg-navy-700"
                          >
                            Collect ₹{balance.toFixed(2)}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {payTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <form
              onSubmit={handleCollect}
              className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900"
            >
              <h3 className="font-bold">Record Fine Payment — {payTarget.user.fullName}</h3>
              <input
                type="number"
                step="0.01"
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="CARD">Card</option>
                <option value="NET_BANKING">Net Banking</option>
              </select>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayTarget(null)}
                  className="rounded-lg border px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
                >
                  Confirm Payment
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
