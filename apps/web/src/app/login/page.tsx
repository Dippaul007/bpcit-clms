"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema, type LoginInput, type LoginRole } from "@bpcit-clms/shared";
import {
  Library,
  AlertCircle,
  Loader2,
  ShieldCheck,
  BookOpen,
  GraduationCap,
  ArrowLeft,
  Sun,
  Moon,
} from "lucide-react";
import { useAuth, getPortalHome } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { RoleSelectionScreen } from "@/components/RoleSelectionScreen";
import { RoleRegisterForm, type RegisterRoleType } from "@/components/RoleRegisterForm";

type RoleSlug = "student" | "librarian" | "admin";

const ROLE_CONFIG: Record<
  RoleSlug,
  {
    apiRole: LoginRole;
    registerRole: RegisterRoleType;
    loginTitle: string;
    registerTitle: string;
    subtitle: string;
    fieldLabel: string;
    placeholder: string;
    buttonLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    iconWrap: string;
  }
> = {
  student: {
    apiRole: "STUDENT",
    registerRole: "STUDENT",
    loginTitle: "Student Login",
    registerTitle: "Student Registration",
    subtitle: "Sign in with your college email or library enrollment number",
    fieldLabel: "College Email or Library Enrollment Number",
    placeholder: "student1@hetc.ac.in or CSE-2024-03-015",
    buttonLabel: "Sign In as Student",
    icon: GraduationCap,
    iconWrap: "bg-sky-100 text-sky-600 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-400 dark:ring-sky-400/25",
  },
  librarian: {
    apiRole: "LIBRARIAN",
    registerRole: "LIBRARIAN",
    loginTitle: "Librarian Login",
    registerTitle: "Librarian Registration",
    subtitle: "Access library operations and catalog management",
    fieldLabel: "College Email",
    placeholder: "librarian@hetc.ac.in",
    buttonLabel: "Sign In as Librarian",
    icon: BookOpen,
    iconWrap: "bg-blue-100 text-blue-600 ring-blue-200 dark:bg-blue-500/15 dark:text-blue-400 dark:ring-blue-400/25",
  },
  admin: {
    apiRole: "ADMIN_PORTAL",
    registerRole: "ADMIN",
    loginTitle: "Admin Portal Login",
    registerTitle: "Admin Registration",
    subtitle: "Authorized access for Admins and Super Admins",
    fieldLabel: "College Email",
    placeholder: "admin@hetc.ac.in",
    buttonLabel: "Sign In to Admin Portal",
    icon: ShieldCheck,
    iconWrap: "bg-indigo-100 text-indigo-600 ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-400/25",
  },
};

function parseRoleSlug(raw: string | null): RoleSlug | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  if (normalized === "student" || normalized === "librarian" || normalized === "admin") {
    return normalized;
  }
  return null;
}

function LoginContent() {
  const { user, loading, getRoleName, login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawRole = searchParams.get("role");
  const roleSlug = parseRoleSlug(rawRole);
  const modeParam = searchParams.get("mode")?.toLowerCase();
  const [mode, setMode] = useState<"login" | "register">(
    modeParam === "register" ? "register" : "login"
  );
  const [serverError, setServerError] = useState<string | null>(null);

  const activeConfig = roleSlug ? ROLE_CONFIG[roleSlug] : null;

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      role: activeConfig?.apiRole ?? "STUDENT",
      identifier: "",
    },
  });

  useEffect(() => {
    if (loading) return;
    const currentRole = getRoleName();
    if (user && currentRole) {
      router.replace(getPortalHome(currentRole));
    }
  }, [user, loading, getRoleName, router]);

  useEffect(() => {
    if (rawRole && !roleSlug) {
      router.replace("/login");
    }
  }, [rawRole, roleSlug, router]);

  useEffect(() => {
    if (activeConfig) {
      setValue("role", activeConfig.apiRole, { shouldValidate: false });
      setServerError(null);
    }
  }, [activeConfig, setValue]);

  useEffect(() => {
    setMode(modeParam === "register" ? "register" : "login");
  }, [modeParam]);

  const switchMode = (nextMode: "login" | "register") => {
    setMode(nextMode);
    setServerError(null);
    if (roleSlug) {
      const target =
        nextMode === "register"
          ? `/login?role=${roleSlug}&mode=register`
          : `/login?role=${roleSlug}`;
      router.replace(target, { scroll: false });
    }
  };

  const onSubmit = async (data: LoginInput) => {
    if (!activeConfig) return;
    setServerError(null);
    const identifier = (data.identifier || data.email || "").trim();
    try {
      await login(identifier, data.password, activeConfig.apiRole);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Login failed");
    }
  };

  if (!roleSlug || !activeConfig) {
    return <RoleSelectionScreen />;
  }

  const RoleIcon = activeConfig.icon;

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-x-hidden bg-slate-50 px-4 py-8 text-slate-900 transition-colors duration-300 sm:px-6 sm:py-12 dark:bg-[#060d1f] dark:text-white">
      {/* Subtle radial glow background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-32 left-1/2 h-[420px] w-[680px] -translate-x-1/2 rounded-full bg-blue-400/20 blur-[120px] dark:bg-blue-600/20" />
        <div className="absolute bottom-[-120px] left-[8%] h-[280px] w-[360px] rounded-full bg-sky-300/20 blur-[110px] dark:bg-sky-500/10" />
        <div className="absolute right-[8%] top-[35%] h-[260px] w-[340px] rounded-full bg-indigo-300/20 blur-[110px] dark:bg-indigo-500/15" />
      </div>

      <div className="relative z-10 w-full max-w-md sm:max-w-lg">
        {/* Top bar: Back button & Theme toggle */}
        <div className="mb-4 flex items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur-md transition hover:border-blue-300 hover:bg-white dark:border-white/10 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:border-blue-400/40 dark:hover:bg-slate-800/80 dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Role Selection</span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur-md transition hover:border-blue-300 hover:bg-white dark:border-white/15 dark:bg-slate-900/75 dark:text-slate-200 dark:hover:border-blue-400/40 dark:hover:text-white"
          >
            {theme === "dark" ? (
              <>
                <Sun className="h-4 w-4 text-amber-400" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-indigo-600" />
                <span>Dark</span>
              </>
            )}
          </button>
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-slate-200/90 bg-white/90 p-6 shadow-[0_20px_60px_rgba(15,23,42,0.10)] backdrop-blur-xl sm:p-8 dark:border-white/10 dark:bg-slate-900/75 dark:shadow-[0_24px_70px_rgba(0,0,0,0.45)]">
          {/* Card Header */}
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/25 ring-1 ring-white/20 dark:from-blue-500 dark:shadow-blue-900/40">
              <Library className="h-6 w-6" />
            </div>
            <p className="text-xs font-semibold tracking-wide text-blue-700 dark:text-blue-300/90">
              HETC Central Library
            </p>
            <div className="mt-2 flex items-center justify-center gap-2">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-lg ring-1 ${activeConfig.iconWrap}`}
              >
                <RoleIcon className="h-4 w-4" />
              </span>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
                {mode === "login" ? activeConfig.loginTitle : activeConfig.registerTitle}
              </h1>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-300/80">{activeConfig.subtitle}</p>
          </div>

          {/* Sign In / Register Switcher */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/10 dark:bg-slate-950/60"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              onClick={() => switchMode("login")}
              className={`rounded-lg py-2 text-xs font-semibold transition sm:text-sm ${
                mode === "login"
                  ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              onClick={() => switchMode("register")}
              className={`rounded-lg py-2 text-xs font-semibold transition sm:text-sm ${
                mode === "register"
                  ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              Register
            </button>
          </div>

          {mode === "login" ? (
            <>
              {serverError && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-300" />
                  <span>{serverError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-200">
                    {activeConfig.fieldLabel}
                  </label>
                  <input
                    type="text"
                    autoComplete="username"
                    placeholder={activeConfig.placeholder}
                    {...register("identifier")}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 dark:border-white/15 dark:bg-slate-950/65 dark:text-white dark:focus:border-blue-400 dark:focus:ring-blue-500/25"
                  />
                  {(errors.identifier || errors.email) && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-300">
                      {errors.identifier?.message || errors.email?.message}
                    </p>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                      Password
                    </label>
                    <Link
                      href="/forgot-password"
                      className="text-xs font-semibold text-blue-700 hover:underline dark:text-sky-400"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <input
                    type="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    {...register("password")}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 dark:border-white/15 dark:bg-slate-950/65 dark:text-white dark:focus:border-blue-400 dark:focus:ring-blue-500/25"
                  />
                  {errors.password && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-300">{errors.password.message}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-500/25 transition hover:from-blue-500 hover:to-indigo-500 disabled:opacity-60 dark:shadow-blue-900/40"
                >
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isSubmitting ? "Signing in..." : activeConfig.buttonLabel}
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
                Don&apos;t have an account?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("register")}
                  className="font-semibold text-blue-700 hover:underline dark:text-sky-400"
                >
                  Register here
                </button>
              </p>
            </>
          ) : (
            <RoleRegisterForm
              role={activeConfig.registerRole}
              onSwitchToLogin={() => switchMode("login")}
            />
          )}
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#060d1f]">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-600 border-t-transparent dark:border-blue-500" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
