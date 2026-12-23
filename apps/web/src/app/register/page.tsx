"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Library, MailCheck, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface SemesterOption {
  id: string;
  number: number;
  name: string;
}

interface CourseOption {
  id: string;
  code: string;
  name: string;
  semesters: SemesterOption[];
}

interface DepartmentOption {
  id: string;
  code: string;
  name: string;
  courses: CourseOption[];
}

export default function RegisterPage() {
  const [step, setStep] = useState<"details" | "otp" | "done">("details");
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [loadingStructure, setLoadingStructure] = useState(true);

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [semesterId, setSemesterId] = useState("");
  const [academicYear, setAcademicYear] = useState("2026-2027");
  const [admissionYear, setAdmissionYear] = useState(String(new Date().getFullYear()));
  const [admissionSemester, setAdmissionSemester] = useState("1");
  const [classRollNumber, setClassRollNumber] = useState("");

  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enrollmentNumber, setEnrollmentNumber] = useState<string | null>(null);

  useEffect(() => {
    setLoadingStructure(true);
    apiFetch<DepartmentOption[]>("/academic/structure", { skipAuth: true })
      .then((res) => {
        if (Array.isArray(res.data) && res.data.length > 0) {
          setDepartments(res.data);
          const firstDept = res.data[0];
          setDepartmentId(firstDept.id);
          const firstCourse = firstDept.courses?.[0];
          if (firstCourse) {
            setCourseId(firstCourse.id);
            const firstSem = firstCourse.semesters?.[0];
            if (firstSem) setSemesterId(firstSem.id);
          }
        }
      })
      .catch(() => {
        setError("Could not load departments from the server. Please refresh and try again.");
      })
      .finally(() => setLoadingStructure(false));
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const selectedDept = departments.find((d) => d.id === departmentId) ?? null;
  const availableCourses = selectedDept?.courses ?? [];
  const selectedCourse = availableCourses.find((c) => c.id === courseId) ?? null;
  const availableSemesters = selectedCourse?.semesters ?? [];

  const handleDepartmentChange = (nextDeptId: string) => {
    setDepartmentId(nextDeptId);
    const dept = departments.find((d) => d.id === nextDeptId);
    const nextCourse = dept?.courses?.[0];
    setCourseId(nextCourse?.id ?? "");
    setSemesterId(nextCourse?.semesters?.[0]?.id ?? "");
  };

  const handleCourseChange = (nextCourseId: string) => {
    setCourseId(nextCourseId);
    const course = availableCourses.find((c) => c.id === nextCourseId);
    setSemesterId(course?.semesters?.[0]?.id ?? "");
  };

  const handleSubmitDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!departmentId) {
      setError("Please select a department.");
      return;
    }
    if (!courseId) {
      setError("No course is configured for the selected department yet. Please contact the library admin.");
      return;
    }
    if (!semesterId) {
      setError("No semester is configured for the selected course yet. Please contact the library admin.");
      return;
    }
    if (phone.trim().length < 10) {
      setError("Please enter a valid phone number (at least 10 digits).");
      return;
    }
    if (!/^\d{4}-\d{4}$/.test(academicYear.trim())) {
      setError("Academic Year must be in YYYY-YYYY format (e.g. 2026-2027).");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ email: string; resendCooldownSeconds: number }>(
        "/auth/register",
        {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim(),
            password,
            phone: phone.trim(),
            departmentId,
            courseId,
            semesterId,
            academicYear: academicYear.trim(),
            admissionYear: Number(admissionYear),
            admissionSemester: Number(admissionSemester),
            classRollNumber: classRollNumber.trim(),
          }),
        }
      );
      setCooldown(res.data.resendCooldownSeconds ?? 60);
      setStep("otp");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send OTP");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        studentProfile?: { enrollmentNumber: string };
      }>("/auth/register/verify-otp", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ email: email.trim(), otp }),
      });
      setEnrollmentNumber(res.data.studentProfile?.enrollmentNumber ?? null);
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid verification code");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0) return;
    setError(null);
    try {
      const res = await apiFetch<{ resendCooldownSeconds: number }>(
        "/auth/register/resend-otp",
        {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({ email: email.trim() }),
        }
      );
      setCooldown(res.data.resendCooldownSeconds ?? 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend OTP");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-navy-950 via-navy-900 to-slate-900 px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200/20 bg-white p-6 shadow-2xl sm:p-8 dark:bg-slate-900">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-navy-900 text-white">
            <Library className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Student Library Registration
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            BPCIT Central Library — Email OTP Verified
          </p>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {step === "details" && (
          <form onSubmit={handleSubmitDetails} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Full Name
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Rahul Sharma"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  College Email
                </label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@bpcit.ac.in"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Password
                </label>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Department
                </label>
                <select
                  required
                  disabled={loadingStructure || departments.length === 0}
                  value={departmentId}
                  onChange={(e) => handleDepartmentChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {loadingStructure ? (
                    <option value="">Loading departments...</option>
                  ) : departments.length === 0 ? (
                    <option value="">No departments available</option>
                  ) : (
                    departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Class Roll Number
                </label>
                <input
                  required
                  value={classRollNumber}
                  onChange={(e) => setClassRollNumber(e.target.value)}
                  placeholder="015"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Admission Year
                </label>
                <input
                  required
                  type="number"
                  min={2000}
                  max={2100}
                  value={admissionYear}
                  onChange={(e) => setAdmissionYear(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Admission Sem
                </label>
                <select
                  value={admissionSemester}
                  onChange={(e) => setAdmissionSemester(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n}>
                      Sem {String(n).padStart(2, "0")}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Academic Year
                </label>
                <input
                  required
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  placeholder="2026-2027"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            {availableCourses.length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Course
                  </label>
                  <select
                    value={courseId}
                    onChange={(e) => handleCourseChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {availableCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                {availableSemesters.length > 0 && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Current Semester
                    </label>
                    <select
                      value={semesterId}
                      onChange={(e) => setSemesterId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      {availableSemesters.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {!loadingStructure && departmentId && availableCourses.length === 0 && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                No courses are set up for this department yet. Choose a department with a course (e.g. CST) or ask the admin to add courses for this department.
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Phone
              </label>
              <input
                required
                minLength={10}
                maxLength={20}
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 9876543210"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || loadingStructure || !departmentId || !courseId || !semesterId}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-navy-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Sending OTP..." : "Send Verification OTP"}
            </button>
          </form>
        )}

        {step === "otp" && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="rounded-lg bg-blue-50 p-4 text-center dark:bg-blue-950/30">
              <MailCheck className="mx-auto mb-2 h-8 w-8 text-navy-700 dark:text-blue-400" />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Enter the 6-digit OTP sent to
              </p>
              <p className="text-sm font-semibold text-navy-800 dark:text-blue-300">{email}</p>
            </div>

            <input
              required
              maxLength={6}
              inputMode="numeric"
              pattern="\d{6}"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              className="w-full rounded-lg border border-slate-300 px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.5em] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />

            <button
              type="submit"
              disabled={submitting || otp.length !== 6}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-navy-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Verify Email &amp; Complete Registration
            </button>

            <div className="text-center text-xs text-slate-500">
              <button
                type="button"
                disabled={cooldown > 0}
                onClick={handleResendOtp}
                className="font-semibold text-navy-700 hover:underline disabled:text-slate-400 dark:text-blue-400"
              >
                {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
              </button>
            </div>
          </form>
        )}

        {step === "done" && (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Email Verified!
            </h2>
            {enrollmentNumber && (
              <div className="rounded-lg bg-slate-100 p-3 dark:bg-slate-800">
                <p className="text-xs text-slate-500">Permanent Library Enrollment Number</p>
                <p className="mt-1 font-mono text-lg font-bold text-navy-800 dark:text-blue-300">
                  {enrollmentNumber}
                </p>
              </div>
            )}
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Your registration is now submitted for administrator approval. Once approved, you can log in using either your email or enrollment number.
            </p>
            <Link
              href="/login"
              className="inline-flex w-full items-center justify-center rounded-lg bg-navy-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-700"
            >
              Go to Login
            </Link>
          </div>
        )}

        {step !== "done" && (
          <div className="mt-6 border-t border-slate-200 pt-4 text-center text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-navy-700 hover:underline dark:text-blue-400">
              Sign in
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
