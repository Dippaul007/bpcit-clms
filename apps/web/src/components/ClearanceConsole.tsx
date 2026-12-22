"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  GraduationCap,
  Search,
  CheckCircle2,
  AlertTriangle,
  Archive,
  FileSpreadsheet,
  Download,
  RefreshCw,
  Loader2,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

interface ClearanceDashboardData {
  summary: {
    totalActiveStudents: number;
    eligibleForClearance: number;
    archivedStudents: number;
    clearedStudents: number;
    studentsWithPendingBooks: number;
    studentsWithOutstandingDues: number;
    successfulArchives: number;
    failedOrPendingArchives: number;
  };
  archives: Array<{
    passingOutYear: number;
    fileName: string;
    status: "PENDING" | "SUCCESS" | "FAILED";
    rowCount: number;
    fileSizeBytes: number;
    errorMessage?: string | null;
    generatedAt?: string | null;
  }>;
}

interface StudentClearanceRow {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  enrollmentNumber: string;
  classRollNumber: string | null;
  admissionYear: number | null;
  admissionSemester: number | null;
  department: { id: string; code: string; name: string };
  currentSemester: { number: number; name: string };
  isArchived: boolean;
  passingOutYear: number | null;
  pendingBooks: number;
  pendingFinesInr: number;
  eligibleForClearance: boolean;
  clearanceRecord?: {
    id: string;
    passingOutYear: number;
    clearanceDate: string;
    status: string;
    outstandingDuesStatus: string;
    approvedByName: string;
    remarks: string | null;
  } | null;
}

interface EligibilityResult {
  student: {
    id: string;
    fullName: string;
    enrollmentNumber: string;
    department: { code: string; name: string };
    currentSemester: { number: number; name: string };
    admissionYear: number | null;
  };
  obligations: {
    totalBooksBorrowed: number;
    activeBooksCount: number;
    overdueBooksCount: number;
    outstandingFinesInr: number;
  };
  eligibleForClearance: boolean;
  blockingReasons: string[];
}

export function ClearanceConsole({ isAdmin }: { isAdmin: boolean }) {
  const [tab, setTab] = useState<"active" | "archive" | "excel">("active");
  const [dashboard, setDashboard] = useState<ClearanceDashboardData | null>(null);
  const [rows, setRows] = useState<StudentClearanceRow[]>([]);
  const [query, setQuery] = useState("");
  const [passingYearFilter, setPassingYearFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Modal state for initiating/completing clearance
  const [selected, setSelected] = useState<EligibilityResult | null>(null);
  const [passingOutYear, setPassingOutYear] = useState(String(new Date().getFullYear()));
  const [clearanceDate, setClearanceDate] = useState(new Date().toISOString().slice(0, 10));
  const [batch, setBatch] = useState("");
  const [remarks, setRemarks] = useState("");
  const [allowException, setAllowException] = useState(false);
  const [exceptionReason, setExceptionReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiFetch<ClearanceDashboardData>("/clearance/dashboard");
      setDashboard(res.data);
    } catch {
      // Non-blocking
    }
  }, []);

  const loadStudents = useCallback(async () => {
    if (tab === "excel") return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        includeArchived: String(tab === "archive"),
        ...(query.trim() ? { q: query.trim() } : {}),
        ...(tab === "archive" && passingYearFilter ? { passingOutYear: passingYearFilter } : {}),
      });
      const res = await apiFetch<StudentClearanceRow[]>(`/clearance/students?${params.toString()}`);
      setRows(res.data);
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "Failed to load students" });
    } finally {
      setLoading(false);
    }
  }, [tab, query, passingYearFilter]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const openClearanceModal = async (studentId: string) => {
    setMessage(null);
    try {
      const res = await apiFetch<EligibilityResult>(`/clearance/eligibility/${studentId}`);
      setSelected(res.data);
      const yr = new Date().getFullYear();
      setPassingOutYear(String(yr));
      setClearanceDate(new Date().toISOString().slice(0, 10));
      setBatch(res.data.student.admissionYear ? `${res.data.student.admissionYear}-${yr}` : "");
      setRemarks("");
      setAllowException(false);
      setExceptionReason("");
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "Eligibility check failed" });
    }
  };

  const handleCompleteClearance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await apiFetch("/clearance/complete", {
        method: "POST",
        body: JSON.stringify({
          studentId: selected.student.id,
          passingOutYear: Number(passingOutYear),
          clearanceDate,
          batch: batch || undefined,
          finalSemester: selected.student.currentSemester.number,
          remarks: remarks || undefined,
          allowException,
          exceptionReason: allowException ? exceptionReason : undefined,
        }),
      });
      setSelected(null);
      setMessage({
        type: "ok",
        text: `Final clearance completed for ${selected.student.enrollmentNumber} and Library_Clearance_${passingOutYear}.xlsx updated.`,
      });
      await Promise.all([loadDashboard(), loadStudents()]);
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "Clearance failed" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegenerateArchive = async (year: number) => {
    setMessage(null);
    try {
      await apiFetch(`/clearance/archives/${year}/regenerate`, { method: "POST" });
      setMessage({ type: "ok", text: `Library_Clearance_${year}.xlsx regenerated successfully.` });
      await loadDashboard();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "Archive regeneration failed" });
    }
  };

  const handleDownloadArchive = async (year: number, fileName: string) => {
    try {
      const token = sessionStorage.getItem("bpcit_access_token");
      const base = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";
      const res = await fetch(`${base}/clearance/archives/${year}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "Download failed" });
    }
  };

  const s = dashboard?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white">
            <GraduationCap className="h-6 w-6 text-navy-700 dark:text-blue-400" />
            Student Graduation & Library Clearance
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Verify obligations, complete final clearance, archive passed-out students, and manage year-wise Excel archives.
          </p>
        </div>
      </div>

      {message && (
        <div
          className={`flex items-center justify-between rounded-lg border p-3 text-sm ${
            message.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
          }`}
        >
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)} className="ml-2 opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <KpiCard label="Active Students" value={s ? s.totalActiveStudents : "—"} />
        <KpiCard label="Eligible" value={s ? s.eligibleForClearance : "—"} />
        <KpiCard label="Archived / Cleared" value={s ? s.archivedStudents : "—"} />
        <KpiCard label="Pending Books" value={s ? s.studentsWithPendingBooks : "—"} />
        <KpiCard label="Pending Dues" value={s ? s.studentsWithOutstandingDues : "—"} />
        <KpiCard label="Yearly Archives" value={s ? s.successfulArchives : "—"} />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        <TabButton active={tab === "active"} onClick={() => setTab("active")}>
          Active Students
        </TabButton>
        <TabButton active={tab === "archive"} onClick={() => setTab("archive")}>
          <Archive className="h-4 w-4" />
          Passed-Out Archive
        </TabButton>
        <TabButton active={tab === "excel"} onClick={() => setTab("excel")}>
          <FileSpreadsheet className="h-4 w-4" />
          Yearly Excel Archives
        </TabButton>
      </div>

      {/* Search bar for Active & Archive tabs */}
      {tab !== "excel" && (
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by student name, enrollment number, or class roll..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          {tab === "archive" && (
            <input
              type="number"
              placeholder="Passing-out year (e.g. 2026)"
              value={passingYearFilter}
              onChange={(e) => setPassingYearFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:w-52 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          )}
        </div>
      )}

      {/* Active / Archive Table */}
      {tab !== "excel" && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {loading ? (
            <div className="flex items-center justify-center gap-2 p-8 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading students...
            </div>
          ) : rows.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              {tab === "archive"
                ? "No archived / passed-out students match your filter."
                : "No active students match your search."}
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">{tab === "archive" ? "Passing-Out Year" : "Pending Books"}</th>
                  <th className="px-4 py-3">{tab === "archive" ? "Clearance Date" : "Pending Dues"}</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{r.fullName}</p>
                      <p className="font-mono text-xs text-slate-500">{r.enrollmentNumber}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {r.department.code} — {r.currentSemester.name}
                    </td>
                    {tab === "archive" ? (
                      <>
                        <td className="px-4 py-3 font-semibold">{r.clearanceRecord?.passingOutYear ?? r.passingOutYear ?? "—"}</td>
                        <td className="px-4 py-3 text-xs">
                          {r.clearanceRecord?.clearanceDate
                            ? new Date(r.clearanceRecord.clearanceDate).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {r.clearanceRecord?.status ?? "ARCHIVED"}
                          </span>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-4 py-3">
                          {r.pendingBooks > 0 ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600">
                              <AlertTriangle className="h-3.5 w-3.5" /> {r.pendingBooks} issued
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                              <CheckCircle2 className="h-3.5 w-3.5" /> 0
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {r.pendingFinesInr > 0 ? `₹${r.pendingFinesInr.toFixed(2)}` : "NIL"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => openClearanceModal(r.id)}
                            className="rounded-lg bg-navy-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-700"
                          >
                            Review & Clear
                          </button>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Yearly Excel Archives Tab */}
      {tab === "excel" && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {!dashboard || dashboard.archives.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No yearly Excel archives generated yet. Complete a student clearance to create one automatically.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-4 py-3">File Name</th>
                  <th className="px-4 py-3">Passing-Out Year</th>
                  <th className="px-4 py-3">Records</th>
                  <th className="px-4 py-3">Export Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {dashboard.archives.map((a) => (
                  <tr key={a.passingOutYear}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold">{a.fileName}</td>
                    <td className="px-4 py-3">{a.passingOutYear}</td>
                    <td className="px-4 py-3">{a.rowCount}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          a.status === "SUCCESS"
                            ? "bg-emerald-100 text-emerald-700"
                            : a.status === "FAILED"
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {a.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => handleRegenerateArchive(a.passingOutYear)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <RefreshCw className="h-3.5 w-3.5" /> Retry / Regenerate
                        </button>
                        {isAdmin && (
                          <button
                            onClick={() => handleDownloadArchive(a.passingOutYear, a.fileName)}
                            className="inline-flex items-center gap-1 rounded-lg bg-navy-800 px-2.5 py-1 text-xs font-semibold text-white hover:bg-navy-700"
                          >
                            <Download className="h-3.5 w-3.5" /> Download
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Complete Clearance Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {selected.student.fullName}
                </h3>
                <p className="font-mono text-xs text-slate-500">
                  {selected.student.enrollmentNumber} • {selected.student.department.code}
                </p>
              </div>
              <button onClick={() => setSelected(null)} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>

            {selected.blockingReasons.length > 0 ? (
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                <p className="font-semibold">Outstanding Obligations:</p>
                <ul className="mt-1 list-disc pl-4">
                  {selected.blockingReasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Eligible for final clearance. All issued books returned and dues cleared.
              </div>
            )}

            <form onSubmit={handleCompleteClearance} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">Passing-Out Year</label>
                  <input
                    required
                    type="number"
                    min={2000}
                    max={2100}
                    value={passingOutYear}
                    onChange={(e) => setPassingOutYear(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Actual Clearance Date</label>
                  <input
                    required
                    type="date"
                    value={clearanceDate}
                    onChange={(e) => setClearanceDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Batch (optional)</label>
                <input
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  placeholder="2023-2026"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Remarks (optional)</label>
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              {selected.blockingReasons.length > 0 && isAdmin && (
                <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={allowException}
                      onChange={(e) => setAllowException(e.target.checked)}
                    />
                    Approve Exception Clearance (Admin only)
                  </label>
                  {allowException && (
                    <input
                      required
                      placeholder="Mandatory reason for policy exception..."
                      value={exceptionReason}
                      onChange={(e) => setExceptionReason(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    (selected.blockingReasons.length > 0 && !(isAdmin && allowException))
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-navy-800 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-700 disabled:opacity-50"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Confirm Final Clearance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{value}</p>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
        active
          ? "bg-navy-800 text-white"
          : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
      }`}
    >
      {children}
    </button>
  );
}
