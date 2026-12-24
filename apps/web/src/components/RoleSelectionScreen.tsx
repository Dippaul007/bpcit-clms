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
  },
  {
    key: "librarian",
    href: "/login?role=librarian",
    title: "Librarian",
    subtitle: "Access library operations and management.",
    icon: BookOpen,
  },
  {
    key: "admin",
    href: "/login?role=admin",
    title: "Admin Portal",
    subtitle: "Administrative access for authorized Admins and Super Admins.",
    badge: "Admin & Super Admin",
    icon: ShieldCheck,
  },
];

export function RoleSelectionScreen() {
  const { theme, toggleTheme } = useTheme();

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-x-hidden bg-[#E8EEF6] px-4 py-12 text-[#0F1E3D] transition-colors duration-300 sm:px-6 lg:px-8 dark:bg-[#060d1f] dark:text-white">
      {/* Light mode: crisp top navy architectural band */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-[38vh] min-h-[260px] bg-gradient-to-b from-[#0F1E3D] to-[#1A3365] dark:hidden"
        aria-hidden="true"
      />

      {/* Dark mode: subtle radial navy-blue glow */}
      <div className="pointer-events-none fixed inset-0 hidden overflow-hidden dark:block" aria-hidden="true">
        <div className="absolute -top-32 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-blue-600/20 blur-[120px]" />
        <div className="absolute bottom-[-120px] left-[10%] h-[300px] w-[380px] rounded-full bg-blue-500/10 blur-[110px]" />
        <div className="absolute right-[8%] top-[35%] h-[280px] w-[360px] rounded-full bg-blue-400/10 blur-[110px]" />
      </div>

      {/* Top-right Theme Toggle */}
      <div className="fixed right-4 top-4 z-20 sm:right-6 sm:top-6">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white shadow-sm backdrop-blur-md transition hover:bg-white/20 dark:border-white/15 dark:bg-slate-900/75 dark:text-slate-200 dark:hover:border-blue-400/40 dark:hover:text-white"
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

      <div className="relative z-10 w-full max-w-5xl">
        {/* Branding Header */}
        <header className="mx-auto mb-10 max-w-2xl text-center sm:mb-12">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/25 bg-white text-[#0F1E3D] shadow-[0_12px_32px_rgba(0,0,0,0.22)] dark:border-white/20 dark:bg-[#173063] dark:text-white">
            <Library className="h-8 w-8" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl md:text-5xl">
            HETC Central Library
          </h1>
          <p className="mt-2.5 text-sm font-medium tracking-wide text-white/85 sm:text-base">
            Hooghly Engineering and Technology College
          </p>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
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
                className="group flex min-h-[210px] flex-col justify-between rounded-2xl border border-[#CBD5E6] border-t-4 border-t-[#0F1E3D] bg-white p-6 shadow-[0_14px_34px_rgba(15,30,61,0.12)] transition duration-300 hover:-translate-y-1 hover:border-[#0F1E3D] hover:shadow-[0_18px_40px_rgba(15,30,61,0.20)] focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]/40 sm:min-h-[235px] sm:p-7 dark:border-white/10 dark:border-t-blue-400/70 dark:bg-slate-900/75 dark:shadow-[0_18px_50px_rgba(0,0,0,0.35)] dark:backdrop-blur-xl dark:hover:border-blue-400/60"
              >
                <div>
                  <div className="mb-5 flex items-center justify-between gap-2">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0F1E3D] text-white shadow-sm transition duration-300 group-hover:bg-[#1A3365] dark:bg-blue-500/20 dark:text-blue-200 dark:ring-1 dark:ring-blue-400/30">
                      <Icon className="h-6 w-6" />
                    </div>
                    {card.badge && (
                      <span className="rounded-full border border-[#CBD5E6] bg-[#EEF3F9] px-2.5 py-1 text-[11px] font-semibold text-[#0F1E3D] dark:border-blue-400/30 dark:bg-blue-500/15 dark:text-blue-200">
                        {card.badge}
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl font-bold tracking-tight text-[#0F1E3D] dark:text-white">
                    {card.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#3B4C6B] dark:text-slate-300/85">
                    {card.subtitle}
                  </p>
                </div>

                <div className="mt-6 flex items-center gap-1.5 text-sm font-semibold text-[#0F1E3D] dark:text-blue-300">
                  <span>Select Role</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                </div>
              </Link>
            );
          })}
        </section>

        <footer className="mt-10 text-center text-xs font-medium text-[#3B4C6B] dark:text-slate-400/75">
          HETC Central Library Management System
        </footer>
      </div>
    </main>
  );
}
