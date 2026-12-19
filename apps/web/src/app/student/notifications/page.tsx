"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export default function StudentNotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);

  const load = useCallback(async () => {
    const res = await apiFetch<NotificationItem[]>("/notifications");
    setItems(res.data);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const markAllRead = async () => {
    await apiFetch("/notifications/read-all", { method: "PATCH" });
    await load();
  };

  return (
    <PortalLayout allowedRoles={["STUDENT", "FACULTY"]} portalTitle="Student Portal">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="h-6 w-6 text-navy-700 dark:text-blue-400" />
            <h2 className="text-xl font-bold">Notifications</h2>
          </div>
          {items.some((i) => !i.isRead) && (
            <button
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <CheckCheck className="h-4 w-4" /> Mark All Read
            </button>
          )}
        </div>

        <div className="space-y-3">
          {items.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No notifications yet.
            </div>
          ) : (
            items.map((n) => (
              <div
                key={n.id}
                className={`rounded-xl border p-4 ${
                  n.isRead
                    ? "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                    : "border-navy-200 bg-navy-50/50 dark:border-navy-800 dark:bg-navy-950/30"
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">{n.title}</p>
                  <span className="text-xs text-slate-400">
                    {new Date(n.createdAt).toLocaleString("en-IN")}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </PortalLayout>
  );
}
