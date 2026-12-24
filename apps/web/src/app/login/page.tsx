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
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-x-hidden bg-[#E8EEF6] px-4 py-8 text-[#0F1E3D] transition-colors duration-300 sm:px-6 sm:py-12 dark:bg-[#060d1f] dark:text-white">
      {/* Light mode: crisp navy top band */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-[34vh] min-h-[220px] bg-gradient-to-b from-[#0F1E3D] to-[#1A3365] dark:hidden"
        aria-hidden="true"
      />

      {/* Dark mode: subtle navy glow */}
      <div className="pointer-events-none fixed inset-0 hidden overflow-hidden dark:block" aria-hidden="true">
        <div className="absolute -top-32 left-1/2 h-[420px] w-[680px] -translate-x-1/2 rounded-full bg-blue-600/20 blur-[120px]" />
        <div className="absolute bottom-[-120px] left-[8%] h-[280px] w-[360px] rounded-full bg-blue-500/10 blur-[110px]" />
        <div className="absolute right-[8%] top-[35%] h-[260px] w-[340px] rounded-full bg-blue-400/10 blur-[110px]" />
      </div>

      <div className="relative z-10 w-full max-w-md sm:max-w-lg">
        {/* Top bar: Back button & Theme toggle */}
        <div className="mb-4 flex items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white shadow-sm backdrop-blur-md transition hover:bg-white/20 dark:border-white/10 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:border-blue-400/40 dark:hover:bg-slate-800/80 dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Role Selection</span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white shadow-sm backdrop-blur-md transition hover:bg-white/20 dark:border-white/15 dark:bg-slate-900/75 dark:text-slate-200 dark:hover:border-blue-400/40 dark:hover:text-white"
          >
            {theme === "dark" ? (
              <>
                <Sun className="h-4 w-4 text-white" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-white" />
                <span>Dark</span>
              </>
            )}
          </button>
        </div>

        {/* Auth Card */}
        <div className="overflow-hidden rounded-2xl border border-[#CBD5E6] bg-white shadow-[0_20px_50px_rgba(15,30,61,0.16)] dark:border-white/10 dark:bg-slate-900/80 dark:shadow-[0_24px_70px_rgba(0,0,0,0.45)] dark:backdrop-blur-xl">
          {/* Card Navy Header Band */}
          <div className="bg-[#0F1E3D] px-6 py-6 text-center text-white dark:border-b dark:border-white/10 dark:bg-[#0D1A35]">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-white/20 bg-white text-[#0F1E3D] shadow-md dark:bg-blue-500/20 dark:text-blue-200">
              <Library className="h-6 w-6" />
            </div>
            <p className="text-xs font-semibold tracking-wide text-white/80">
              HETC Central Library
            </p>
            <div className="mt-2 flex items-center justify-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15 text-white">
                <RoleIcon className="h-4 w-4" />
              </span>
              <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
                {mode === "login" ? activeConfig.loginTitle : activeConfig.registerTitle}
              </h1>
            </div>
            <p className="mt-1.5 text-xs text-white/75">{activeConfig.subtitle}</p>
          </div>

          <div className="p-6 sm:p-8">
            {/* Sign In / Register Switcher */}
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-[#CBD5E6] bg-[#EEF3F9] p-1 dark:border-white/10 dark:bg-slate-950/60"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                onClick={() => switchMode("login")}
                className={`rounded-lg py-2 text-xs font-semibold transition sm:text-sm ${
                  mode === "login"
                    ? "bg-[#0F1E3D] text-white shadow dark:bg-blue-600"
                    : "text-[#3B4C6B] hover:text-[#0F1E3D] dark:text-slate-300 dark:hover:text-white"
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
                    ? "bg-[#0F1E3D] text-white shadow dark:bg-blue-600"
                    : "text-[#3B4C6B] hover:text-[#0F1E3D] dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                Register
              </button>
            </div>

            {mode === "login" ? (
              <>
                {serverError && (
                  <div className="mb-4 flex items-start gap-2 rounded-xl border border-[#0F1E3D]/25 bg-[#EEF3F9] p-3 text-sm text-[#0F1E3D] dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#0F1E3D] dark:text-red-300" />
                    <span>{serverError}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#0F1E3D] dark:text-slate-200">
                      {activeConfig.fieldLabel}
                    </label>
                    <input
                      type="text"
                      autoComplete="username"
                      placeholder={activeConfig.placeholder}
                      {...register("identifier")}
                      className="w-full rounded-xl border border-[#B8C5DA] bg-white px-3.5 py-2.5 text-sm text-[#0F1E3D] placeholder-[#7A8AA6] outline-none transition focus:border-[#0F1E3D] focus:ring-2 focus:ring-[#0F1E3D]/15 dark:border-white/15 dark:bg-slate-950/65 dark:text-white dark:placeholder-slate-400 dark:focus:border-blue-400 dark:focus:ring-blue-500/25"
                    />
                    {(errors.identifier || errors.email) && (
                      <p className="mt-1 text-xs font-medium text-[#0F1E3D] dark:text-red-300">
                        {errors.identifier?.message || errors.email?.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="block text-xs font-semibold text-[#0F1E3D] dark:text-slate-200">
                        Password
                      </label>
                      <Link
                        href="/forgot-password"
                        className="text-xs font-semibold text-[#1A3365] hover:underline dark:text-blue-300"
                      >
                        Forgot password?
                      </Link>
                    </div>
                    <input
                      type="password"
                      autoComplete="current-password"
                      placeholder="••••••••"
                      {...register("password")}
                      className="w-full rounded-xl border border-[#B8C5DA] bg-white px-3.5 py-2.5 text-sm text-[#0F1E3D] placeholder-[#7A8AA6] outline-none transition focus:border-[#0F1E3D] focus:ring-2 focus:ring-[#0F1E3D]/15 dark:border-white/15 dark:bg-slate-950/65 dark:text-white dark:placeholder-slate-400 dark:focus:border-blue-400 dark:focus:ring-blue-500/25"
                    />
                    {errors.password && (
                      <p className="mt-1 text-xs font-medium text-[#0F1E3D] dark:text-red-300">
                        {errors.password.message}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F1E3D] px-4 py-3 text-sm font-semibold text-white shadow-md shadow-[#0F1E3D]/25 transition hover:bg-[#1A3365] disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    {isSubmitting ? "Signing in..." : activeConfig.buttonLabel}
                  </button>
                </form>

                <p className="mt-5 text-center text-xs text-[#3B4C6B] dark:text-slate-400">
                  Don&apos;t have an account?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("register")}
                    className="font-semibold text-[#0F1E3D] hover:underline dark:text-blue-300"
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
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#E8EEF6] dark:bg-[#060d1f]">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#0F1E3D] border-t-transparent dark:border-blue-500" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
