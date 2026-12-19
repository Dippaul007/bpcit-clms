"use client";

import React, { useEffect, useState } from "react";
import { IndianRupee } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";

interface FineItem {
  id: string;
  type: string;
  amount: string;
  paidAmount: string;
  status: string;
  reason: string;
  payments: Array<{ receiptNumber: string; amount: string; method: string; paidAt: string }>;
}

export default function StudentFinesPage() {
  const [fines, setFines] = useState<FineItem[]>([]);

  useEffect(() => {
    apiFetch<FineItem[]>("/fines")
      .then((res) => setFines(res.data))
      .catch(() => {});
  }, []);

  return (
    <PortalLayout allowedRoles={["STUDENT", "FACULTY"]} portalTitle="Student Portal">
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <IndianRupee className="h-6 w-6 text-navy-700 dark:text-blue-400" />
          <h2 className="text-xl font-bold">My Fines & Payment Receipts</h2>
        </div>

        <div className="space-y-3">
          {fines.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              You have no library fines.
            </div>
          ) : (
            fines.map((f) => (
              <div
                key={f.id}
                className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{f.reason}</p>
                    <p className="text-xs text-slate-500">
                      Total: ₹{Number(f.amount).toFixed(2)} • Paid: ₹
                      {Number(f.paidAmount).toFixed(2)}
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold dark:bg-slate-800">
                    {f.status}
                  </span>
                </div>
                {f.payments.length > 0 && (
                  <div className="mt-3 border-t pt-2 text-xs text-slate-500 dark:border-slate-800">
                    Receipts:{" "}
                    {f.payments
                      .map(
                        (p) =>
                          `${p.receiptNumber} (₹${Number(p.amount).toFixed(2)} via ${p.method})`
                      )
                      .join(" • ")}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </PortalLayout>
  );
}
