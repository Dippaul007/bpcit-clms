"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { registerStudentSchema, type RegisterStudentInput } from "@bpcit-clms/shared";
import { Library, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface Semester {
  id: string;
  number: number;
  name: string;
}

interface Course {
  id: string;
  code: string;
  name: string;
  semesters: Semester[];
}

interface Department {
  id: string;
  code: string;
  name: string;
  courses: Course[];
}

export default function RegisterPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterStudentInput>({
    resolver: zodResolver(registerStudentSchema),
    defaultValues: { academicYear: "2026-2027" },
  });

  const selectedDeptId = watch("departmentId");
  const selectedCourseId = watch("courseId");

  useEffect(() => {
    apiFetch<Department[]>("/academic/structure", { skipAuth: true })
      .then((res) => setDepartments(res.data))
      .catch(() => setServerError("Unable to load BPCIT departments. Is the API server running?"));
  }, []);

  const availableCourses =
    departments.find((d) => d.id === selectedDeptId)?.courses ?? [];
  const availableSemesters =
    availableCourses.find((c) => c.id === selectedCourseId)?.semesters ?? [];

  const onSubmit = async (data: RegisterStudentInput) => {
    setServerError(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch("/auth/register", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify(data),
      });
      setSuccessMsg(res.message);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Registration failed");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-navy-950 via-navy-900 to-slate-900 px-4 py-10">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200/20 bg-white p-8 shadow-2xl dark:bg-slate-900">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-white">
            <Library className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Student Library Registration
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Bipradas Pal Chowdhury Institute of Technology — Subject to Librarian Approval
          </p>
        </div>

        {serverError && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        {successMsg ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center text-emerald-800">
            <CheckCircle2 className="mx-auto mb-2 h-10 w-10 text-emerald-600" />
            <p className="font-semibold">Registration Submitted!</p>
            <p className="mt-1 text-sm">{successMsg}</p>
            <Link
              href="/login"
              className="mt-4 inline-block rounded-lg bg-navy-800 px-5 py-2 text-sm font-semibold text-white hover:bg-navy-700"
            >
              Back to Login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Full Name
              </label>
              <input
                {...register("fullName")}
                placeholder="e.g. Ritwik Das"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              {errors.fullName && <p className="mt-1 text-xs text-red-600">{errors.fullName.message}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Email Address
              </label>
              <input
                type="email"
                {...register("email")}
                placeholder="name@bpcit.ac.in"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Phone Number
              </label>
              <input
                {...register("phone")}
                placeholder="+91-9876543210"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Enrollment / Registration No.
              </label>
              <input
                {...register("enrollmentNumber")}
                placeholder="D242501001"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              {errors.enrollmentNumber && (
                <p className="mt-1 text-xs text-red-600">{errors.enrollmentNumber.message}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Academic Year
              </label>
              <input
                {...register("academicYear")}
                placeholder="2026-2027"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              {errors.academicYear && (
                <p className="mt-1 text-xs text-red-600">{errors.academicYear.message}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Department
              </label>
              <select
                {...register("departmentId")}
                onChange={(e) => {
                  setValue("departmentId", e.target.value);
                  setValue("courseId", "");
                  setValue("semesterId", "");
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Select Department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </select>
              {errors.departmentId && (
                <p className="mt-1 text-xs text-red-600">{errors.departmentId.message}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Course
              </label>
              <select
                {...register("courseId")}
                onChange={(e) => {
                  setValue("courseId", e.target.value);
                  setValue("semesterId", "");
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Select Course</option>
                {availableCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {errors.courseId && (
                <p className="mt-1 text-xs text-red-600">{errors.courseId.message}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Semester
              </label>
              <select
                {...register("semesterId")}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Select Semester</option>
                {availableSemesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {errors.semesterId && (
                <p className="mt-1 text-xs text-red-600">{errors.semesterId.message}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Password
              </label>
              <input
                type="password"
                {...register("password")}
                placeholder="Min 8 chars, A-Z, a-z, 0-9"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              {errors.password && (
                <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-navy-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-700 disabled:opacity-60"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Registration
              </button>
            </div>
          </form>
        )}

        <div className="mt-5 text-center text-sm text-slate-600 dark:text-slate-400">
          Already approved?{" "}
          <Link href="/login" className="font-semibold text-navy-700 hover:underline dark:text-blue-400">
            Sign in here
          </Link>
        </div>
      </div>
    </div>
  );
}
