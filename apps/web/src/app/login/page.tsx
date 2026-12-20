"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema, type LoginInput } from "@bpcit-clms/shared";

type LoginRole = "SUPER_ADMIN" | "LIBRARIAN" | "STUDENT";

import {
  Library,
  AlertCircle,
  Loader2,
  ShieldCheck,
  BookOpen,
  GraduationCap,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const ROLE_OPTIONS: Array<{
  value: LoginRole;
  label: string;
  placeholder: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    value: "SUPER_ADMIN",
    label: "Admin",
    placeholder: "admin@bpcit.ac.in",
    icon: ShieldCheck,
  },
  {
    value: "LIBRARIAN",
    label: "Librarian",
    placeholder: "librarian@bpcit.ac.in",
    icon: BookOpen,
  },
  {
    value: "STUDENT",
    label: "Student",
    placeholder: "student1@bpcit.ac.in",
    icon: GraduationCap,
  },
];

export default function LoginPage() {
  const { login } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<LoginRole>("STUDENT");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  const handleRoleSelect = (role: LoginRole) => {
    setSelectedRole(role);
    setServerError(null);
  };

  const activeRoleOption =
    ROLE_OPTIONS.find((option) => option.value === selectedRole) ?? ROLE_OPTIONS[2];

  const onSubmit = async (data: LoginInput) => {
    setServerError(null);
    try {
      await login(data.email, data.password, selectedRole);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Login failed");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-navy-950 via-navy-900 to-slate-900 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200/20 bg-white p-6 shadow-2xl sm:p-8 dark:bg-slate-900">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-navy-900 text-white">
            <Library className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            BPCIT Central Library
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Bipradas Pal Chowdhury Institute of Technology
          </p>
        </div>

        {serverError && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Sign in as
            </label>
            <div
              role="radiogroup"
              aria-label="Select account role"
              className="grid grid-cols-3 gap-2"
            >
              {ROLE_OPTIONS.map((option) => {
                const Icon = option.icon;
                const isSelected = selectedRole === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => handleRoleSelect(option.value)}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-3 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-navy-700/30 sm:text-sm ${
                      isSelected
                        ? "border-navy-800 bg-navy-800 text-white shadow-md dark:border-blue-500 dark:bg-navy-700"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:border-navy-300 hover:bg-slate-100 hover:text-navy-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-500"
                    }`}
                  >
                    <Icon className={`h-5 w-5 ${isSelected ? "text-white" : "text-navy-800 dark:text-blue-400"}`} />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              College Email
            </label>
            <input
              type="email"
              placeholder={activeRoleOption.placeholder}
              {...register("email")}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Password
            </label>
            <input
              type="password"
              placeholder="••••••••"
              {...register("password")}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            {errors.password && (
              <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-navy-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-700 disabled:opacity-60"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {isSubmitting ? "Signing in..." : `Sign In as ${activeRoleOption.label}`}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-200 pt-4 text-center text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
          New BPCIT student?{" "}
          <Link href="/register" className="font-semibold text-navy-700 hover:underline dark:text-blue-400">
            Register for Library Access
          </Link>
        </div>
      </div>
    </div>
  );
}