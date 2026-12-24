"use client";

import React from "react";
import Link from "next/link";
import {
  Library,
  GraduationCap,
  BookOpen,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";

const ROLE_CARDS = [
  {
    key: "student",
    href: "/login?role=student",
    title: "Student",
    subtitle: "Access your library account, search books and manage borrowing.",
    icon: GraduationCap,
    iconWrap: "bg-sky-500/15 text-sky-400 ring-sky-400/25 group-hover:bg-sky-500/25",
    accentText: "text-sky-400",
    glowHover: "hover:border-sky-400/50 hover:shadow-[0_0_40px_rgba(56,189,248,0.16)]",
  },
  {
    key: "librarian",
    href: "/login?role=librarian",
    title: "Librarian",
    subtitle: "Access library operations and management.",
    icon: BookOpen,
    iconWrap: "bg-blue-500/15 text-blue-400 ring-blue-400/25 group-hover:bg-blue-500/25",
    accentText: "text-blue-400",
    glowHover: "hover:border-blue-400/50 hover:shadow-[0_0_40px_rgba(59,130,246,0.18)]",
  },
  {
    key: "admin",
    href: "/login?role=admin",
    title: "Admin Portal",
    subtitle: "Administrative access for authorized Admins and Super Admins.",
    badge: "Admin & Super Admin",
    icon: ShieldCheck,
    iconWrap: "bg-indigo-500/15 text-indigo-300 ring-indigo-400/25 group-hover:bg-indigo-500/25",
    accentText: "text-indigo-300",
    glowHover: "hover:border-indigo-400/50 hover:shadow-[0_0_40px_rgba(129,140,248,0.18)]",
  },
];

export function RoleSelectionScreen() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-x-hidden bg-[#060d1f] px-4 py-12 text-white sm:px-6 lg:px-8">
      {/* Subtle dark navy radial glow background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-32 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-blue-600/20 blur-[120px]" />
        <div className="absolute bottom-[-120px] left-[10%] h-[300px] w-[380px] rounded-full bg-sky-500/10 blur-[110px]" />
        <div className="absolute right-[8%] top-[35%] h-[280px] w-[360px] rounded-full bg-indigo-500/15 blur-[110px]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,0.12),transparent_60%)]" />
      </div>

      <div className="relative z-10 w-full max-w-5xl">
        {/* Branding Header */}
        <header className="mx-auto mb-10 max-w-2xl text-center sm:mb-12">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-[0_12px_36px_rgba(37,99,235,0.45)] ring-1 ring-white/20">
            <Library className="h-8 w-8" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl md:text-5xl">
            HETC{" "}
            <span className="bg-gradient-to-r from-sky-400 via-blue-400 to-indigo-300 bg-clip-text text-transparent">
              Central Library
            </span>
          </h1>
          <p className="mt-2.5 text-sm font-medium tracking-wide text-blue-200/80 sm:text-base">
            Hooghly Engineering and Technology College
          </p>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300/85 sm:text-base">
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
                className={`group flex min-h-[210px] flex-col justify-between rounded-2xl border border-white/10 bg-slate-900/70 p-6 shadow-[0_18px_50px_rgba(0,0,0,0.35)] backdrop-blur-xl transition duration-300 hover:-translate-y-1 focus:outline-none focus:ring-2 focus:ring-blue-400/70 sm:min-h-[235px] sm:p-7 ${card.glowHover}`}
              >
                <div>
                  <div className="mb-5 flex items-center justify-between gap-2">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-xl ring-1 transition duration-300 ${card.iconWrap}`}
                    >
                      <Icon className="h-6 w-6" />
                    </div>
                    {card.badge && (
                      <span className="rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-semibold text-indigo-200">
                        {card.badge}
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl font-bold tracking-tight text-white">
                    {card.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300/85">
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

        <footer className="mt-10 text-center text-xs text-slate-400/75">
          HETC Central Library Management System
        </footer>
      </div>
    </main>
  );
}
