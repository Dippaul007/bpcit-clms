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
} from "lucide-react";
import { useAuth, getPortalHome } from "@/context/AuthContext";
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
    iconWrap: "bg-sky-500/15 text-sky-400 ring-sky-400/25",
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
    iconWrap: "bg-blue-500/15 text-blue-400 ring-blue-400/25",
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
    iconWrap: "bg-indigo-500/15 text-indigo-300 ring-indigo-400/25",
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

  // Redirect already authenticated users to their dashboard
  useEffect(() => {
    if (loading) return;
    const currentRole = getRoleName();
    if (user && currentRole) {
      router.replace(getPortalHome(currentRole));
    }
  }, [user, loading, getRoleName, router]);

  // Reject invalid role query values cleanly
  useEffect(() => {
    if (rawRole && !roleSlug) {
      router.replace("/login");
    }
  }, [rawRole, roleSlug, router]);

  // Keep form role and mode synced with URL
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

  // No valid role selected -> show Page One (Welcome & Role Selection)
  if (!roleSlug || !activeConfig) {
    return <RoleSelectionScreen />;
  }

  const RoleIcon = activeConfig.icon;

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-x-hidden bg-[#060d1f] px-4 py-8 text-white sm:px-6 sm:py-12">
      {/* Subtle dark navy radial glow background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-32 left-1/2 h-[420px] w-[680px] -translate-x-1/2 rounded-full bg-blue-600/20 blur-[120px]" />
        <div className="absolute bottom-[-120px] left-[8%] h-[280px] w-[360px] rounded-full bg-sky-500/10 blur-[110px]" />
        <div className="absolute right-[8%] top-[35%] h-[260px] w-[340px] rounded-full bg-indigo-500/15 blur-[110px]" />
      </div>

      <div className="relative z-10 w-full max-w-md sm:max-w-lg">
        {/* Back button */}
        <div className="mb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/70 px-3.5 py-2 text-xs font-semibold text-slate-200 backdrop-blur-md transition hover:border-blue-400/40 hover:bg-slate-800/80 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Role Selection</span>
          </Link>
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/75 p-6 shadow-[0_24px_70px_rgba(0,0,0,0.45)] backdrop-blur-xl sm:p-8">
          {/* Card Header */}
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-900/40 ring-1 ring-white/20">
              <Library className="h-6 w-6" />
            </div>
            <p className="text-xs font-semibold tracking-wide text-blue-300/90">
              HETC Central Library
            </p>
            <div className="mt-2 flex items-center justify-center gap-2">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-lg ring-1 ${activeConfig.iconWrap}`}
              >
                <RoleIcon className="h-4 w-4" />
              </span>
              <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
                {mode === "login" ? activeConfig.loginTitle : activeConfig.registerTitle}
              </h1>
            </div>
            <p className="mt-1.5 text-xs text-slate-300/80">{activeConfig.subtitle}</p>
          </div>

          {/* Sign In / Register Switcher */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-slate-950/60 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              onClick={() => switchMode("login")}
              className={`rounded-lg py-2 text-xs font-semibold transition sm:text-sm ${
                mode === "login"
                  ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow"
                  : "text-slate-300 hover:text-white"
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
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Register
            </button>
          </div>

          {mode === "login" ? (
            <>
              {serverError && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-400/30 bg-red-500/15 p-3 text-sm text-red-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                  <span>{serverError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-200">
                    {activeConfig.fieldLabel}
                  </label>
                  <input
                    type="text"
                    autoComplete="username"
                    placeholder={activeConfig.placeholder}
                    {...register("identifier")}
                    className="w-full rounded-xl border border-white/15 bg-slate-950/65 px-3.5 py-2.5 text-sm text-white placeholder-slate-400 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/25"
                  />
                  {(errors.identifier || errors.email) && (
                    <p className="mt-1 text-xs text-red-300">
                      {errors.identifier?.message || errors.email?.message}
                    </p>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="block text-xs font-medium text-slate-200">
                      Password
                    </label>
                    <Link
                      href="/forgot-password"
                      className="text-xs font-semibold text-sky-400 hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <input
                    type="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    {...register("password")}
                    className="w-full rounded-xl border border-white/15 bg-slate-950/65 px-3.5 py-2.5 text-sm text-white placeholder-slate-400 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/25"
                  />
                  {errors.password && (
                    <p className="mt-1 text-xs text-red-300">{errors.password.message}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-900/40 transition hover:from-blue-500 hover:to-indigo-500 disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isSubmitting ? "Signing in..." : activeConfig.buttonLabel}
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-slate-400">
                Don&apos;t have an account?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("register")}
                  className="font-semibold text-sky-400 hover:underline"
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
        <div className="flex min-h-screen items-center justify-center bg-[#060d1f] text-white">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
