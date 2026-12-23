"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Users,
  Search,
  X,
  Copy,
  Check,
  KeyRound,
  ShieldCheck,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Lock,
} from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

interface UserRow {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  status: string;
  lastLoginAt?: string | null;
  createdAt?: string;
  role: { name: string };
  studentProfile?: {
    studentCode: string;
    enrollmentNumber: string;
    admissionYear?: number | null;
    classRollNumber?: string | null;
    department?: { code: string; name?: string } | null;
  } | null;
}

export default function AdminUsersPage() {
  const { getRoleName } = useAuth();
  const actorRole = getRoleName();
  const isSuperAdmin = actorRole === "SUPER_ADMIN";
  const [users, setUsers] = useState<UserRow[]>([]);
  const [q, setQ] = useState("");
  const [selectedUser, setSelectedUser] = useState<UserRow | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Admin password reset state inside the member card
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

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
    setSelectedUser((prev) => (prev && prev.id === id ? { ...prev, status } : prev));
  };

  const approve = async (id: string) => {
    await apiFetch(`/users/${id}/approve`, { method: "PATCH" });
    await load();
    setSelectedUser((prev) => (prev && prev.id === id ? { ...prev, status: "ACTIVE" } : prev));
  };

  const reject = async (id: string) => {
    await apiFetch(`/users/${id}/reject`, {
      method: "PATCH",
      body: JSON.stringify({}),
    });
    await load();
    setSelectedUser((prev) => (prev && prev.id === id ? { ...prev, status: "REJECTED" } : prev));
  };

  const canApproveRow = (roleName: string) =>
    roleName === "ADMIN" ? isSuperAdmin : roleName !== "SUPER_ADMIN";

  const openMemberCard = (user: UserRow) => {
    setSelectedUser(user);
    setNewPassword("");
    setShowNewPassword(false);
    setResetError(null);
    setResetSuccess(null);
    setCopiedField(null);
  };

  const copyValue = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField((cur) => (cur === label ? null : cur)), 1800);
    } catch {
      // Clipboard may be blocked in some browsers
    }
  };

  const handleAdminPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setResetError(null);
    setResetSuccess(null);

    if (newPassword.length < 8) {
      setResetError("Password must be at least 8 characters.");
      return;
    }
    if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setResetError("Include at least one uppercase letter, one lowercase letter, and one number.");
      return;
    }

    setResetting(true);
    try {
      const res = await apiFetch(`/users/${selectedUser.id}/reset-password`, {
        method: "PATCH",
        body: JSON.stringify({ newPassword }),
      });
      setResetSuccess(res.message || "Password updated successfully.");
    } catch (err) {
      setResetError(err instanceof Error ? err.message : "Failed to reset password.");
    } finally {
      setResetting(false);
    }
  };

  const renderCopyRow = (label: string, value: string) => (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/60">
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </p>
        <p className="truncate font-mono text-xs font-semibold text-slate-900 dark:text-white">
          {value}
        </p>
      </div>
      <button
        type="button"
        onClick={() => copyValue(label, value)}
        className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600"
      >
        {copiedField === label ? (
          <>
            <Check className="h-3 w-3 text-emerald-600" /> Copied
          </>
        ) : (
          <>
            <Copy className="h-3 w-3" /> Copy
          </>
        )}
      </button>
    </div>
  );

  return (
    <PortalLayout allowedRoles={["SUPER_ADMIN", "ADMIN"]} portalTitle="Super Admin Portal">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-6 w-6 text-navy-700 dark:text-blue-400" />
            <div>
              <h2 className="text-xl font-bold">User &amp; Account Governance</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click any member&apos;s name to view their ID card and reset their password.
              </p>
            </div>
          </div>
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
                <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openMemberCard(u)}
                      className="text-left font-semibold text-navy-800 hover:underline dark:text-blue-400"
                    >
                      {u.fullName}
                    </button>
                    <p className="text-xs text-slate-500">
                      {u.email}
                      {u.studentProfile ? ` • ${u.studentProfile.enrollmentNumber || u.studentProfile.studentCode}` : ""}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">{u.role.name}</td>
                  <td className="px-4 py-3 text-xs">{u.status}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openMemberCard(u)}
                        className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        View ID Card
                      </button>
                      {u.status === "PENDING_APPROVAL" ? (
                        canApproveRow(u.role.name) ? (
                          <>
                            <button
                              onClick={() => approve(u.id)}
                              className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => reject(u.id)}
                              className="rounded bg-red-600 px-3 py-1 text-xs font-semibold text-white"
                            >
                              Reject
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-400">Super Admin only</span>
                        )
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
                    </div>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-500">
                    No members found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admin-Only Member Account & Credentials Card Modal */}
      {selectedUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onClick={() => setSelectedUser(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-navy-800 dark:bg-blue-950/60 dark:text-blue-300">
                  <ShieldCheck className="h-3.5 w-3.5" /> Admin-Only Account Card
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {selectedUser.fullName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedUser.role.name} • {selectedUser.status}
                  {selectedUser.studentProfile?.department?.code
                    ? ` • ${selectedUser.studentProfile.department.code}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                aria-label="Close card"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {renderCopyRow("Login Email / ID", selectedUser.email)}
              {selectedUser.studentProfile?.enrollmentNumber &&
                renderCopyRow("Library Enrollment Number", selectedUser.studentProfile.enrollmentNumber)}
              {selectedUser.studentProfile?.studentCode &&
                renderCopyRow("Student Code", selectedUser.studentProfile.studentCode)}
              {selectedUser.phone && renderCopyRow("Phone", selectedUser.phone)}
              {renderCopyRow("System User ID", selectedUser.id)}
              {selectedUser.lastLoginAt && (
                <p className="px-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Last login: {new Date(selectedUser.lastLoginAt).toLocaleString()}
                </p>
              )}
            </div>

            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50">
              <div className="mb-2 flex items-center gap-2">
                <Lock className="h-4 w-4 text-navy-700 dark:text-blue-400" />
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Password Management
                </h4>
              </div>
              {selectedUser.role.name === "SUPER_ADMIN" && !isSuperAdmin ? (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  Protected account: Admins cannot modify or reset a Super Admin password.
                </p>
              ) : (
                <>
              <p className="mb-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                For security, existing passwords are stored as one-way encrypted{" "}
                <span className="font-mono">bcrypt</span> hashes and cannot be viewed in plain text.
                You can set a new password directly below (all active sessions for this user will be signed out).
              </p>

              {resetError && (
                <div className="mb-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{resetError}</span>
                </div>
              )}

              {resetSuccess && (
                <div className="mb-3 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{resetSuccess}</span>
                </div>
              )}

              <form onSubmit={handleAdminPasswordReset} className="space-y-2.5">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showNewPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password (A-Z, a-z, 0-9, 8+)"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-9 text-xs dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label="Toggle password visibility"
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                    >
                      {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {newPassword && (
                    <button
                      type="button"
                      onClick={() => copyValue("New Password", newPassword)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200"
                    >
                      {copiedField === "New Password" ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={resetting || !newPassword}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-navy-800 px-3 py-2 text-xs font-semibold text-white hover:bg-navy-700 disabled:opacity-60"
                >
                  {resetting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="h-3.5 w-3.5" />
                  )}
                  {resetting ? "Updating Password..." : "Set New Password"}
                </button>
              </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </PortalLayout>
  );
}
