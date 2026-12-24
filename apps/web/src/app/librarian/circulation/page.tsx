"use client";

import React, { useState } from "react";
import { AlertCircle, BookOpen, CheckCircle2, MapPin, User, ArrowRightLeft, RotateCcw, IdCard } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { BookScanner } from "@/components/BookScanner";
import { apiFetch } from "@/lib/api";

interface ScannedCopyResult {
  copy: {
    id: string;
    copyCode: string;
    status: string;
    condition: string;
    branch: { code: string; name: string };
    shelf?: { code: string; rackNumber: string; floor: string } | null;
  };
  catalog: {
    id: string;
    catalogCode: string;
    title: string;
    isbn13?: string | null;
    edition?: string | null;
    authors: string[];
    publisher?: string | null;
  };
  activeBorrow: {
    id: string;
    receiptCode: string;
    issueDate: string;
    dueDate: string;
    overdueDays: number;
    borrower: {
      fullName: string;
      email: string;
      studentProfile?: { studentCode: string; enrollmentNumber: string } | null;
    };
  } | null;
  actions: {
    canIssue: boolean;
    canReturn: boolean;
    blockReason: string | null;
  };
}

interface ScannedStudentResult {
  studentId: string;
  userId: string;
  fullName: string;
  email: string;
  status: string;
  enrollmentNumber: string;
  studentCode: string;
  department: { code: string; name: string };
  course: { code: string; name: string };
  currentSemester: { number: number; name: string };
  admissionYear: number | null;
  admissionSemester: number | null;
  classRollNumber: string | null;
  maxBorrowLimit: number;
  activeBorrowCount: number;
  activeBorrows: Array<{
    id: string;
    receiptCode: string;
    dueDate: string;
    copy: { copyCode: string; catalog: { title: string } };
  }>;
}

export default function LibrarianCirculationPage() {
  const [scanMode, setScanMode] = useState<"book" | "student">("student");
  const [scanned, setScanned] = useState<ScannedCopyResult | null>(null);
  const [scannedStudent, setScannedStudent] = useState<ScannedStudentResult | null>(null);
  const [borrowerIdentifier, setBorrowerIdentifier] = useState("");
  const [returnCondition, setReturnCondition] = useState("GOOD");
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleScan = async (code: string) => {
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      if (scanMode === "student") {
        const res = await apiFetch<ScannedStudentResult>("/scanner/identify-student", {
          method: "POST",
          body: JSON.stringify({ code }),
        });
        setScannedStudent(res.data);
        setBorrowerIdentifier(res.data.enrollmentNumber);
        setSuccessMsg(
          `Student recognized: ${res.data.fullName} (${res.data.enrollmentNumber}). Switch to "Scan Book Copy" to issue a book.`
        );
      } else {
        const res = await apiFetch<ScannedCopyResult>("/scanner/identify", {
          method: "POST",
          body: JSON.stringify({ code }),
        });
        setScanned(res.data);
      }
    } catch (err) {
      if (scanMode === "student") {
        setScannedStudent(null);
        setError(err instanceof Error ? err.message : "Failed to recognize student ID barcode");
      } else {
        setScanned(null);
        setError(err instanceof Error ? err.message : "Failed to identify scanned book");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanned) return;
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ receiptCode: string; dueDate: string }>("/circulation/issue", {
        method: "POST",
        body: JSON.stringify({
          copyCode: scanned.copy.copyCode,
          borrowerIdentifier,
        }),
      });
      setSuccessMsg(
        `Issued ${scanned.copy.copyCode}! Receipt: ${res.data.receiptCode} • Due: ${new Date(
          res.data.dueDate
        ).toLocaleDateString("en-IN")}`
      );
      setBorrowerIdentifier("");
      await handleScan(scanned.copy.copyCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Issue failed");
    } finally {
      setLoading(false);
    }
  };

  const handleReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanned) return;
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{
        returnTx: { receiptCode: string };
        overdueDays: number;
        fineAmount: number;
      }>("/circulation/return", {
        method: "POST",
        body: JSON.stringify({
          copyCode: scanned.copy.copyCode,
          conditionOnReturn: returnCondition,
          remarks: remarks || undefined,
        }),
      });
      setSuccessMsg(
        `Returned ${scanned.copy.copyCode}! Receipt: ${res.data.returnTx.receiptCode}${
          res.data.fineAmount > 0 ? ` • Overdue Fine: ₹${res.data.fineAmount}` : ""
        }`
      );
      setRemarks("");
      await handleScan(scanned.copy.copyCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Return failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <PortalLayout allowedRoles={["LIBRARIAN", "ADMIN", "SUPER_ADMIN"]} portalTitle="Librarian Portal">
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Scan & Circulation Desk
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Scan a physical copy to issue to a student/faculty or process a return
          </p>
        </div>

        {/* Scan Mode Selector (Librarian only) */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setScanMode("student");
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              scanMode === "student"
                ? "bg-navy-800 text-white shadow-sm"
                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            <IdCard className="h-4 w-4" />
            Scan Student ID Barcode
          </button>
          <button
            type="button"
            onClick={() => {
              setScanMode("book");
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              scanMode === "book"
                ? "bg-navy-800 text-white shadow-sm"
                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            <BookOpen className="h-4 w-4" />
            Scan Book Barcode
          </button>
        </div>

        <BookScanner onScan={handleScan} disabled={loading} mode={scanMode} />

        {/* Recognized Student ID Card */}
        {scannedStudent && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-5 dark:border-blue-900/50 dark:bg-blue-950/30">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-700 dark:text-blue-400">
                  Recognized Student
                </p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {scannedStudent.fullName}
                </h3>
                <p className="font-mono text-sm font-semibold text-navy-800 dark:text-blue-300">
                  {scannedStudent.enrollmentNumber}
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {scannedStudent.department.code} — {scannedStudent.department.name} • {scannedStudent.currentSemester.name}
                  {scannedStudent.classRollNumber ? ` • Roll: ${scannedStudent.classRollNumber}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm dark:bg-slate-900 dark:text-slate-200">
                  Borrowed: {scannedStudent.activeBorrowCount} / {scannedStudent.maxBorrowLimit}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setScannedStudent(null);
                    setBorrowerIdentifier("");
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  Clear
                </button>
              </div>
            </div>
            {scannedStudent.activeBorrows.length > 0 && (
              <div className="mt-3 border-t border-blue-200/70 pt-3 dark:border-blue-900/50">
                <p className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Currently Issued Books:
                </p>
                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                  {scannedStudent.activeBorrows.map((b) => (
                    <li key={b.id}>
                      <span className="font-mono font-semibold">{b.copy.copyCode}</span> — {b.copy.catalog.title} (Due: {new Date(b.dueDate).toLocaleDateString("en-IN")})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/50 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {scanned && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-navy-50 px-2.5 py-0.5 font-mono text-xs font-bold text-navy-800 dark:bg-navy-900 dark:text-blue-300">
                    {scanned.copy.copyCode}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs dark:bg-slate-800">
                    {scanned.catalog.catalogCode}
                  </span>
                </div>
                <h3 className="mt-2 flex items-center gap-2 text-lg font-bold">
                  <BookOpen className="h-5 w-5 text-navy-700 dark:text-blue-400" />
                  {scanned.catalog.title}
                </h3>
                <p className="text-sm text-slate-500">{scanned.catalog.authors.join(", ")}</p>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                  scanned.copy.status === "AVAILABLE"
                    ? "bg-emerald-100 text-emerald-800"
                    : scanned.copy.status === "ISSUED"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-red-100 text-red-800"
                }`}
              >
                {scanned.copy.status}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/50">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                  <MapPin className="h-3.5 w-3.5" /> Location & Condition
                </p>
                <p className="mt-1 font-medium">
                  {scanned.copy.branch.name} —{" "}
                  {scanned.copy.shelf
                    ? `${scanned.copy.shelf.code} (${scanned.copy.shelf.rackNumber})`
                    : "Unassigned"}
                </p>
                <p className="text-xs text-slate-500">Condition: {scanned.copy.condition}</p>
              </div>

              {scanned.activeBorrow && (
                <div className="rounded-lg bg-amber-50 p-3 dark:bg-amber-950/30">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase text-amber-700 dark:text-amber-400">
                    <User className="h-3.5 w-3.5" /> Currently Issued To
                  </p>
                  <p className="mt-1 font-semibold">{scanned.activeBorrow.borrower.fullName}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Due: {new Date(scanned.activeBorrow.dueDate).toLocaleDateString("en-IN")}
                    {scanned.activeBorrow.overdueDays > 0 &&
                      ` (${scanned.activeBorrow.overdueDays} day(s) overdue)`}
                  </p>
                </div>
              )}
            </div>

            {/* Issue Form */}
            {(scanned.actions.canIssue || scanned.copy.status === "RESERVED") && (
              <form onSubmit={handleIssue} className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800">
                <h4 className="mb-3 flex items-center gap-2 text-sm font-bold">
                  <ArrowRightLeft className="h-4 w-4 text-navy-700" />
                  Issue This Copy
                </h4>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <input
                    required
                    value={borrowerIdentifier}
                    onChange={(e) => setBorrowerIdentifier(e.target.value)}
                    placeholder="Enter Student ID (BPCIT-STU-...), Enrollment No., or Email"
                    className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="rounded-lg bg-navy-800 px-5 py-2 text-sm font-semibold text-white hover:bg-navy-700 disabled:opacity-50"
                  >
                    Confirm Issue
                  </button>
                </div>
              </form>
            )}

            {/* Return Form */}
            {scanned.actions.canReturn && (
              <form onSubmit={handleReturn} className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800">
                <h4 className="mb-3 flex items-center gap-2 text-sm font-bold">
                  <RotateCcw className="h-4 w-4 text-emerald-600" />
                  Process Book Return
                </h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <select
                    value={returnCondition}
                    onChange={(e) => setReturnCondition(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="GOOD">Condition: Good</option>
                    <option value="FAIR">Condition: Fair</option>
                    <option value="POOR">Condition: Poor</option>
                    <option value="DAMAGED">Condition: Damaged</option>
                  </select>
                  <input
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Optional return remarks"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    Confirm Return
                  </button>
                </div>
              </form>
            )}

            {scanned.actions.blockReason && (
              <p className="mt-4 rounded-lg bg-red-50 p-3 text-xs font-medium text-red-700">
                {scanned.actions.blockReason}
              </p>
            )}
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
