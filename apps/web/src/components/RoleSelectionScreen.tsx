"use client";

import React from "react";
import Link from "next/link";
import {
  Library,
  GraduationCap,
  BookOpen,
  ShieldCheck,
  ArrowRight,
  Sun,
  Moon,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";

const ROLE_CARDS = [
  {
    key: "student",
    href: "/login?role=student",
    title: "Student",
    subtitle: "Access your library account, search books and manage borrowing.",
    icon: GraduationCap,
    iconWrap:
      "bg-sky-100 text-sky-600 ring-sky-200 group-hover:bg-sky-200/80 dark:bg-sky-500/15 dark:text-sky-400 dark:ring-sky-400/25 dark:group-hover:bg-sky-500/25",
    accentText: "text-sky-600 dark:text-sky-400",
    glowHover:
      "hover:border-sky-400/70 hover:shadow-[0_12px_36px_rgba(14,165,233,0.18)] dark:hover:border-sky-400/50 dark:hover:shadow-[0_0_40px_rgba(56,189,248,0.16)]",
  },
  {
    key: "librarian",
    href: "/login?role=librarian",
    title: "Librarian",
    subtitle: "Access library operations and management.",
    icon: BookOpen,
    iconWrap:
      "bg-blue-100 text-blue-600 ring-blue-200 group-hover:bg-blue-200/80 dark:bg-blue-500/15 dark:text-blue-400 dark:ring-blue-400/25 dark:group-hover:bg-blue-500/25",
    accentText: "text-blue-600 dark:text-blue-400",
    glowHover:
      "hover:border-blue-400/70 hover:shadow-[0_12px_36px_rgba(37,99,235,0.18)] dark:hover:border-blue-400/50 dark:hover:shadow-[0_0_40px_rgba(59,130,246,0.18)]",
  },
  {
    key: "admin",
    href: "/login?role=admin",
    title: "Admin Portal",
    subtitle: "Administrative access for authorized Admins and Super Admins.",
    badge: "Admin & Super Admin",
    icon: ShieldCheck,
    iconWrap:
      "bg-indigo-100 text-indigo-600 ring-indigo-200 group-hover:bg-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-400/25 dark:group-hover:bg-indigo-500/25",
    accentText: "text-indigo-600 dark:text-indigo-300",
    glowHover:
      "hover:border-indigo-400/70 hover:shadow-[0_12px_36px_rgba(79,70,229,0.18)] dark:hover:border-indigo-400/50 dark:hover:shadow-[0_0_40px_rgba(129,140,248,0.18)]",
  },
];

export function RoleSelectionScreen() {
  const { theme, toggleTheme } = useTheme();

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-x-hidden bg-slate-50 px-4 py-12 text-slate-900 transition-colors duration-300 sm:px-6 lg:px-8 dark:bg-[#060d1f] dark:text-white">
      {/* Subtle radial glow background (adapts for light & dark themes) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-32 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-blue-400/20 blur-[120px] dark:bg-blue-600/20" />
        <div className="absolute bottom-[-120px] left-[10%] h-[300px] w-[380px] rounded-full bg-sky-300/20 blur-[110px] dark:bg-sky-500/10" />
        <div className="absolute right-[8%] top-[35%] h-[280px] w-[360px] rounded-full bg-indigo-300/20 blur-[110px] dark:bg-indigo-500/15" />
      </div>

      {/* Top-right Theme Toggle */}
      <div className="fixed right-4 top-4 z-20 sm:right-6 sm:top-6">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur-md transition hover:border-blue-300 hover:bg-white dark:border-white/15 dark:bg-slate-900/75 dark:text-slate-200 dark:hover:border-blue-400/40 dark:hover:text-white"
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

      <div className="relative z-10 w-full max-w-5xl">
        {/* Branding Header */}
        <header className="mx-auto mb-10 max-w-2xl text-center sm:mb-12">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-[0_12px_36px_rgba(37,99,235,0.35)] ring-1 ring-white/20 dark:from-blue-500 dark:shadow-[0_12px_36px_rgba(37,99,235,0.45)]">
            <Library className="h-8 w-8" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl md:text-5xl dark:text-white">
            HETC{" "}
            <span className="bg-gradient-to-r from-blue-600 via-sky-500 to-indigo-600 bg-clip-text text-transparent dark:from-sky-400 dark:via-blue-400 dark:to-indigo-300">
              Central Library
            </span>
          </h1>
          <p className="mt-2.5 text-sm font-medium tracking-wide text-blue-700/90 sm:text-base dark:text-blue-200/80">
            Hooghly Engineering and Technology College
          </p>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300/85">
            Welcome to the digital library portal. Select your role to continue.
          </p>
        </header>

        {/* Three Large Role Selection Cards */}
        <section
          aria-label="Select your portal role"
          className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-3 md:gap-6"
        >
          {ROLE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.key}
                href={card.href}
                className={`group flex min-h-[210px] flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/85 p-6 shadow-[0_12px_32px_rgba(15,23,42,0.08)] backdrop-blur-xl transition duration-300 hover:-translate-y-1 focus:outline-none focus:ring-2 focus:ring-blue-500/60 sm:min-h-[235px] sm:p-7 dark:border-white/10 dark:bg-slate-900/70 dark:shadow-[0_18px_50px_rgba(0,0,0,0.35)] ${card.glowHover}`}
              >
                <div>
                  <div className="mb-5 flex items-center justify-between gap-2">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-xl ring-1 transition duration-300 ${card.iconWrap}`}
                    >
                      <Icon className="h-6 w-6" />
                    </div>
                    {card.badge && (
                      <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-200">
                        {card.badge}
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                    {card.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300/85">
                    {card.subtitle}
                  </p>
                </div>

                <div className={`mt-6 flex items-center gap-1.5 text-sm font-semibold ${card.accentText}`}>
                  <span>Select Role</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                </div>
              </Link>
            );
          })}
        </section>

        <footer className="mt-10 text-center text-xs text-slate-500 dark:text-slate-400/75">
          HETC Central Library Management System
        </footer>
      </div>
    </main>
  );
}
