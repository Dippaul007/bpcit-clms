"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  LayoutDashboard,
  Users,
  ScanBarcode,
  ArrowLeftRight,
  BookmarkCheck,
  IndianRupee,
  Bell,
  Settings,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Library,
  GraduationCap,
} from "lucide-react";
import { useAuth, getPortalHome } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";

interface NavItem {
  label: string;
  shortLabel?: string;
  href: string;
  icon: React.ReactNode;
}

const ROLE_NAV: Record<string, NavItem[]> = {
  STUDENT: [
    { label: "Dashboard", shortLabel: "Home", href: "/student", icon: <LayoutDashboard className="h-5 w-5" /> },
    { label: "Book Catalog", shortLabel: "Catalog", href: "/student/books", icon: <BookOpen className="h-5 w-5" /> },
    { label: "My Borrowings", shortLabel: "Books", href: "/student/borrowings", icon: <ArrowLeftRight className="h-5 w-5" /> },
    { label: "Reservations", shortLabel: "Holds", href: "/student/reservations", icon: <BookmarkCheck className="h-5 w-5" /> },
    { label: "Fines & Payments", shortLabel: "Fines", href: "/student/fines", icon: <IndianRupee className="h-5 w-5" /> },
    { label: "Notifications", shortLabel: "Alerts", href: "/student/notifications", icon: <Bell className="h-5 w-5" /> },
  ],
  FACULTY: [
    { label: "Dashboard", shortLabel: "Home", href: "/student", icon: <LayoutDashboard className="h-5 w-5" /> },
    { label: "Book Catalog", shortLabel: "Catalog", href: "/student/books", icon: <BookOpen className="h-5 w-5" /> },
    { label: "My Borrowings", shortLabel: "Books", href: "/student/borrowings", icon: <ArrowLeftRight className="h-5 w-5" /> },
  ],
  LIBRARIAN: [
    { label: "Dashboard", shortLabel: "Home", href: "/librarian", icon: <LayoutDashboard className="h-5 w-5" /> },
    { label: "Book Inventory", shortLabel: "Books", href: "/librarian/books", icon: <BookOpen className="h-5 w-5" /> },
    { label: "Scan & Circulation", shortLabel: "Scan", href: "/librarian/circulation", icon: <ScanBarcode className="h-5 w-5" /> },
    { label: "Reservations", shortLabel: "Holds", href: "/librarian/reservations", icon: <BookmarkCheck className="h-5 w-5" /> },
    { label: "Fines Collection", shortLabel: "Fines", href: "/librarian/fines", icon: <IndianRupee className="h-5 w-5" /> },
    { label: "Student Approvals", shortLabel: "Users", href: "/librarian/approvals", icon: <Users className="h-5 w-5" /> },
    { label: "Graduation & Clearance", shortLabel: "Clearance", href: "/librarian/clearance", icon: <GraduationCap className="h-5 w-5" /> },
  ],
  SUPER_ADMIN: [
    { label: "Admin Overview", shortLabel: "Home", href: "/admin", icon: <LayoutDashboard className="h-5 w-5" /> },
    { label: "Users & Approvals", shortLabel: "Users", href: "/admin/users", icon: <Users className="h-5 w-5" /> },
    { label: "Books & Inventory", shortLabel: "Books", href: "/admin/books", icon: <BookOpen className="h-5 w-5" /> },
    { label: "Policies & Fines", shortLabel: "Policy", href: "/admin/policies", icon: <Settings className="h-5 w-5" /> },
    { label: "Graduation & Clearance", shortLabel: "Clearance", href: "/admin/clearance", icon: <GraduationCap className="h-5 w-5" /> },
    { label: "Audit & Security", shortLabel: "Audit", href: "/admin/audit", icon: <ShieldCheck className="h-5 w-5" /> },
  ],
};

interface PortalLayoutProps {
  allowedRoles: string[];
  portalTitle: string;
  children: React.ReactNode;
}

export function PortalLayout({ allowedRoles, portalTitle, children }: PortalLayoutProps) {
  const { user, loading, logout, getRoleName } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const role = getRoleName();

  useEffect(() => {
    if (loading) return;
    if (!user || !role) {
      router.replace("/login");
      return;
    }
    if (!allowedRoles.includes(role)) {
      router.replace(getPortalHome(role));
    }
  }, [user, loading, role, allowedRoles, router]);

  if (loading || !user || !role || !allowedRoles.includes(role)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-navy-700 border-t-transparent" />
      </div>
    );
  }

  const navItems = ROLE_NAV[role === "ADMIN" ? "SUPER_ADMIN" : role] ?? [];
  const bottomNavItems = navItems.slice(0, 5);

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-slate-50 dark:bg-slate-950">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar (drawer on mobile, fixed rail on desktop) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 max-w-[82vw] flex-col bg-navy-900 text-white shadow-xl transition-transform duration-200 lg:static lg:w-64 lg:max-w-none lg:translate-x-0 lg:shadow-none ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-navy-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-700">
              <Library className="h-5 w-5 text-blue-200" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight">BPCIT Library</p>
              <p className="text-[11px] text-blue-200/80">{portalTitle}</p>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
            className="rounded-lg p-1.5 text-blue-200 hover:bg-navy-800 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors lg:rounded-lg lg:py-2.5 ${
                  active
                    ? "bg-navy-700 text-white shadow-sm"
                    : "text-blue-100/80 hover:bg-navy-800 hover:text-white"
                }`}
              >
                {item.icon}
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-navy-800 p-4">
          <div className="mb-3 rounded-xl bg-navy-800/70 p-3">
            <p className="truncate text-sm font-semibold">{user.fullName}</p>
            <p className="truncate text-xs text-blue-200/80">{user.email}</p>
            <span className="mt-1.5 inline-block rounded bg-navy-700 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-100">
              {role.replace("_", " ")}
            </span>
          </div>
          <button
            onClick={logout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-navy-700 px-3 py-2.5 text-sm font-medium text-blue-100 transition hover:bg-navy-800 lg:rounded-lg lg:py-2"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile-native app bar / Desktop header */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 sm:px-4 lg:px-8 lg:py-3">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="rounded-xl p-2 text-slate-700 active:bg-slate-100 dark:text-slate-200 dark:active:bg-slate-800 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-slate-900 dark:text-white sm:hidden">
                BPCIT Library
              </h1>
              <h1 className="hidden truncate text-base font-semibold text-slate-900 dark:text-white sm:block">
                Bipradas Pal Chowdhury Institute of Technology
              </h1>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400 sm:text-xs">
                {portalTitle}
              </p>
            </div>
          </div>

          <button
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
            className="shrink-0 rounded-xl border border-slate-200 p-2 text-slate-600 active:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:active:bg-slate-800"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        {/* Scrollable page body with bottom space for Android tab bar */}
        <main className="min-w-0 flex-1 overflow-x-hidden p-3.5 pb-24 sm:p-5 sm:pb-24 lg:p-8 lg:pb-8">
          {children}
        </main>

        {/* Native-style Bottom Tab Navigation (Mobile / Android App only) */}
        <nav
          aria-label="Bottom navigation"
          className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 lg:hidden"
        >
          <div className="grid grid-cols-5 items-center">
            {bottomNavItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[10px] font-semibold transition-colors ${
                    active
                      ? "text-navy-800 dark:text-blue-400"
                      : "text-slate-500 active:text-navy-700 dark:text-slate-400"
                  }`}
                >
                  <span
                    className={`rounded-full px-3 py-1 transition-colors ${
                      active ? "bg-navy-100/90 dark:bg-navy-800/80" : ""
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span className="truncate">{item.shortLabel ?? item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
