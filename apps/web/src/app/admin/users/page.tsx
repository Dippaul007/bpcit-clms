"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Users, Search } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";

interface UserRow {
  id: string;
  fullName: string;
  email: string;
  status: string;
  role: { name: string };
  studentProfile?: { studentCode: string; enrollmentNumber: string } | null;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    const params = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
    const res = await apiFetch<UserRow[]>(`/users${params}`);
    setUsers(res.data);
  }, [q]);

  useEffect(() => {
    const t = setTimeout(() => load().catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [load]);

  const changeStatus = async (id: string, status: "ACTIVE" | "SUSPENDED") => {
    await apiFetch(`/users/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    await load();
  };

  const approve = async (id: string) => {
    await apiFetch(`/users/${id}/approve`, { method: "PATCH" });
    await load();
  };

  return (
    <PortalLayout allowedRoles={["SUPER_ADMIN"]} portalTitle="Super Admin Portal">
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <Users className="h-6 w-6 text-navy-700 dark:text-blue-400" />
          <h2 className="text-xl font-bold">User & Account Governance</h2>
        </div>

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name, email, student ID, enrollment..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold">{u.fullName}</p>
                    <p className="text-xs text-slate-500">
                      {u.email}
                      {u.studentProfile ? ` • ${u.studentProfile.studentCode}` : ""}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">{u.role.name}</td>
                  <td className="px-4 py-3 text-xs">{u.status}</td>
                  <td className="px-4 py-3 text-right">
                    {u.status === "PENDING_APPROVAL" ? (
                      <button
                        onClick={() => approve(u.id)}
                        className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white"
                      >
                        Approve
                      </button>
                    ) : u.role.name !== "SUPER_ADMIN" ? (
                      u.status === "ACTIVE" ? (
                        <button
                          onClick={() => changeStatus(u.id, "SUSPENDED")}
                          className="rounded bg-red-600 px-3 py-1 text-xs font-semibold text-white"
                        >
                          Suspend
                        </button>
                      ) : (
                        <button
                          onClick={() => changeStatus(u.id, "ACTIVE")}
                          className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white"
                        >
                          Activate
                        </button>
                      )
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PortalLayout>
  );
}
