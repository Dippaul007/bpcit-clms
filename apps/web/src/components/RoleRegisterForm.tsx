"use client";

import React, { useEffect, useState } from "react";
import {
  MailCheck,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type Step = "form" | "otp" | "done";
export type RegisterRoleType = "STUDENT" | "LIBRARIAN" | "ADMIN";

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

const ROLE_HINTS: Record<RegisterRoleType, string> = {
  STUDENT: "Email OTP verified • Approved by Chief Librarian / Admin",
  LIBRARIAN: "Email OTP verified • Approved by Admin / Super Admin",
  ADMIN: "Email OTP verified • Approved by Super Admin",
};

const INPUT_CLS =
  "w-full rounded-xl border border-[#B8C5DA] bg-white px-3.5 py-2.5 text-sm text-[#0F1E4D] placeholder-[#7A8AA6] outline-none transition focus:border-[#0F1E4D] focus:ring-2 focus:ring-[#0F1E4D]/15 disabled:opacity-60 dark:border-white/15 dark:bg-slate-950/65 dark:text-white dark:placeholder-slate-400 dark:focus:border-blue-400 dark:focus:ring-blue-500/25";
const LABEL_CLS = "mb-1.5 block text-xs font-semibold text-[#0F1E4D] dark:text-slate-200";

interface RoleRegisterFormProps {
  role: RegisterRoleType;
  onSwitchToLogin: () => void;
}

export function RoleRegisterForm({ role, onSwitchToLogin }: RoleRegisterFormProps) {
  const [step, setStep] = useState<Step>("form");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");

  // Student-specific fields
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [loadingStructure, setLoadingStructure] = useState(role === "STUDENT");
  const [structureError, setStructureError] = useState<string | null>(null);
  const [departmentId, setDepartmentId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [semesterId, setSemesterId] = useState("");
  const [admissionYear, setAdmissionYear] = useState(String(new Date().getFullYear()));
  const [admissionSemester, setAdmissionSemester] = useState("1");
  const [classRollNumber, setClassRollNumber] = useState("");
  const [academicYear, setAcademicYear] = useState(
    `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`
  );

  // OTP state
  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enrollmentNumber, setEnrollmentNumber] = useState<string | null>(null);
  const [employeeCode, setEmployeeCode] = useState<string | null>(null);

  // Reset form errors/step when selected role changes
  useEffect(() => {
    setStep("form");
    setError(null);
    setOtp("");
    setEnrollmentNumber(null);
    setEmployeeCode(null);
  }, [role]);

  useEffect(() => {
    if (role !== "STUDENT") {
      setLoadingStructure(false);
      return;
    }
    let active = true;
    setLoadingStructure(true);
    setStructureError(null);
    apiFetch<DepartmentOption[]>("/academic/structure", { skipAuth: true })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res.data) ? res.data : [];
        setDepartments(list);
        if (list.length > 0) {
          const defaultDept = list.find((d) => d.courses.length > 0) ?? list[0];
          setDepartmentId(defaultDept.id);
          const firstCourse = defaultDept.courses?.[0];
          if (firstCourse) {
            setCourseId(firstCourse.id);
            const firstSem = firstCourse.semesters?.[0];
            if (firstSem) setSemesterId(firstSem.id);
          }
        }
      })
      .catch(() => {
        if (!active) return;
        setStructureError("Could not load departments from the server. Please refresh and try again.");
      })
      .finally(() => {
        if (active) setLoadingStructure(false);
      });
    return () => {
      active = false;
    };
  }, [role]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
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

    if (phone.trim().length < 10) {
      setError("Please enter a valid phone number (at least 10 digits).");
      return;
    }

    if (role === "STUDENT") {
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
      if (!/^\d{4}-\d{4}$/.test(academicYear.trim())) {
        setError("Academic Year must be in YYYY-YYYY format (e.g. 2026-2027).");
        return;
      }
    }

    setSubmitting(true);
    try {
      if (role === "STUDENT") {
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
      } else {
        const res = await apiFetch<{ email: string; resendCooldownSeconds: number }>(
          "/auth/register/staff",
          {
            method: "POST",
            skipAuth: true,
            body: JSON.stringify({
              fullName: fullName.trim(),
              email: email.trim(),
              password,
              phone: phone.trim(),
              role,
            }),
          }
        );
        setCooldown(res.data.resendCooldownSeconds ?? 60);
      }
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
      if (role === "STUDENT") {
        const res = await apiFetch<{
          studentProfile?: { enrollmentNumber: string };
        }>("/auth/register/verify-otp", {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({ email: email.trim(), otp }),
        });
        setEnrollmentNumber(res.data.studentProfile?.enrollmentNumber ?? null);
      } else {
        const res = await apiFetch<{
          librarianProfile?: { employeeCode: string };
        }>("/auth/register/staff/verify-otp", {
          method: "POST",
          skipAuth: true,
          body: JSON.stringify({ email: email.trim(), otp, role }),
        });
        setEmployeeCode(res.data.librarianProfile?.employeeCode ?? null);
      }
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
      const endpoint =
        role === "STUDENT" ? "/auth/register/resend-otp" : "/auth/register/staff/resend-otp";
      const payload = role === "STUDENT" ? { email: email.trim() } : { email: email.trim(), role };
      const res = await apiFetch<{ resendCooldownSeconds: number }>(endpoint, {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify(payload),
      });
      setCooldown(res.data.resendCooldownSeconds ?? 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend OTP");
    }
  };

  return (
    <div>
      <p className="mb-4 text-center text-xs text-[#3B4C6B] dark:text-blue-200/80">{ROLE_HINTS[role]}</p>

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-300" />
          <span>{error}</span>
        </div>
      )}

      {step === "form" && (
        <form onSubmit={handleSubmitDetails} className="space-y-3.5">
          {role === "STUDENT" && structureError && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{structureError}</span>
            </div>
          )}

          <div>
            <label className={LABEL_CLS}>Full Name</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full name"
              className={INPUT_CLS}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLS}>College Email</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@hetc.ac.in"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Password</label>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 chars (A-Z, a-z, 0-9)"
                className={INPUT_CLS}
              />
            </div>
          </div>

          {role === "STUDENT" && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={LABEL_CLS}>Department</label>
                  <select
                    required
                    disabled={loadingStructure || departments.length === 0}
                    value={departmentId}
                    onChange={(e) => handleDepartmentChange(e.target.value)}
                    className={INPUT_CLS}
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
                  <label className={LABEL_CLS}>Class Roll Number</label>
                  <input
                    required
                    value={classRollNumber}
                    onChange={(e) => setClassRollNumber(e.target.value)}
                    placeholder="015"
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className={LABEL_CLS}>Admission Year</label>
                  <input
                    required
                    type="number"
                    min={2015}
                    max={2100}
                    value={admissionYear}
                    onChange={(e) => setAdmissionYear(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>Admission Sem</label>
                  <select
                    value={admissionSemester}
                    onChange={(e) => setAdmissionSemester(e.target.value)}
                    className={INPUT_CLS}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        Sem {String(n).padStart(2, "0")}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={LABEL_CLS}>Academic Year</label>
                  <input
                    required
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    placeholder="2026-2027"
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              {availableCourses.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className={LABEL_CLS}>Course</label>
                    <select
                      value={courseId}
                      onChange={(e) => handleCourseChange(e.target.value)}
                      className={INPUT_CLS}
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
                      <label className={LABEL_CLS}>Current Semester</label>
                      <select
                        value={semesterId}
                        onChange={(e) => setSemesterId(e.target.value)}
                        className={INPUT_CLS}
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
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200">
                  No courses are set up for this department yet. Choose a department with a course (e.g. CSE) or ask the admin to add courses for this department.
                </div>
              )}
            </>
          )}

          <div>
            <label className={LABEL_CLS}>Phone</label>
            <input
              required
              minLength={10}
              maxLength={20}
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 9876543210"
              className={INPUT_CLS}
            />
          </div>

          <button
            type="submit"
            disabled={
              submitting ||
              (role === "STUDENT" &&
                (loadingStructure || !departmentId || !courseId || !semesterId))
            }
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F1E4D] px-4 py-3 text-sm font-semibold text-white shadow-md shadow-[#0F1E4D]/25 transition hover:bg-[#182D6B] dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? "Sending OTP..." : "Send Verification OTP"}
          </button>
        </form>
      )}

      {step === "otp" && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div className="rounded-xl border border-[#CBD5E6] bg-[#EEF3F9] p-4 text-center dark:border-blue-400/25 dark:bg-blue-500/10">
            <MailCheck className="mx-auto mb-2 h-8 w-8 text-[#0F1E4D] dark:text-blue-300" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Enter the 6-digit OTP sent to
            </p>
            <p className="mt-0.5 text-sm font-semibold text-[#0F1E4D] dark:text-blue-300">{email}</p>
          </div>

          <input
            required
            maxLength={6}
            inputMode="numeric"
            pattern="\d{6}"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
            className="w-full rounded-xl border border-[#B8C5DA] bg-white px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.5em] text-[#0F1E4D] outline-none focus:border-[#0F1E4D] focus:ring-2 focus:ring-[#0F1E4D]/15 dark:border-white/15 dark:bg-slate-950/70 dark:text-white dark:focus:border-blue-400 dark:focus:ring-blue-500/25"
          />

          <button
            type="submit"
            disabled={submitting || otp.length !== 6}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F1E4D] px-4 py-3 text-sm font-semibold text-white shadow-md shadow-[#0F1E4D]/25 transition hover:bg-[#182D6B] dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Verify Email &amp; Complete Registration
          </button>

          <div className="text-center text-xs text-slate-500 dark:text-slate-400">
            <button
              type="button"
              disabled={cooldown > 0}
              onClick={handleResendOtp}
              className="font-semibold text-[#0F1E4D] hover:underline disabled:text-[#7A8AA6] dark:text-blue-300 dark:disabled:text-slate-500"
            >
              {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
            </button>
          </div>
        </form>
      )}

      {step === "done" && (
        <div className="space-y-4 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-[#0F1E4D] dark:text-blue-300" />
          <h3 className="text-lg font-bold text-[#0F1E4D] dark:text-white">Email Verified!</h3>
          {enrollmentNumber && (
            <div className="rounded-xl border border-[#CBD5E6] bg-[#EEF3F9] p-3 dark:border-white/10 dark:bg-slate-950/60">
              <p className="text-xs text-slate-500 dark:text-slate-400">Permanent Library Enrollment Number</p>
              <p className="mt-1 font-mono text-lg font-bold text-[#0F1E4D] dark:text-blue-300">
                {enrollmentNumber}
              </p>
            </div>
          )}
          {employeeCode && (
            <div className="rounded-xl border border-[#CBD5E6] bg-[#EEF3F9] p-3 dark:border-white/10 dark:bg-slate-950/60">
              <p className="text-xs text-slate-500 dark:text-slate-400">Staff Employee Code</p>
              <p className="mt-1 font-mono text-lg font-bold text-[#0F1E4D] dark:text-blue-300">
                {employeeCode}
              </p>
            </div>
          )}
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {role === "ADMIN"
              ? "Your Admin registration is pending approval by a Super Admin. You will be able to sign in once approved."
              : role === "LIBRARIAN"
              ? "Your Librarian registration is pending approval by an Admin or Super Admin. You will be able to sign in once approved."
              : "Your registration is submitted for approval. Once approved, you can log in using either your email or enrollment number."}
          </p>
          <button
            type="button"
            onClick={onSwitchToLogin}
            className="inline-flex w-full items-center justify-center rounded-xl bg-[#0F1E4D] px-4 py-3 text-sm font-semibold text-white hover:bg-[#182D6B] dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            Go to Login
          </button>
        </div>
      )}
    </div>
  );
}
