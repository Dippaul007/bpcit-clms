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
} from "lucide-react";
import { useAuth, getPortalHome } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
}

const ROLE_NAV: Record<string, NavItem[]> = {
  STUDENT: [
    { label: "Dashboard", href: "/student", icon: <LayoutDashboard className="h-4 w-4" /> },
    { label: "Book Catalog", href: "/student/books", icon: <BookOpen className="h-4 w-4" /> },
    { label: "My Borrowings", href: "/student/borrowings", icon: <ArrowLeftRight className="h-4 w-4" /> },
    { label: "Reservations", href: "/student/reservations", icon: <BookmarkCheck className="h-4 w-4" /> },
    { label: "Fines & Payments", href: "/student/fines", icon: <IndianRupee className="h-4 w-4" /> },
    { label: "Notifications", href: "/student/notifications", icon: <Bell className="h-4 w-4" /> },
  ],
  FACULTY: [
    { label: "Dashboard", href: "/student", icon: <LayoutDashboard className="h-4 w-4" /> },
    { label: "Book Catalog", href: "/student/books", icon: <BookOpen className="h-4 w-4" /> },
    { label: "My Borrowings", href: "/student/borrowings", icon: <ArrowLeftRight className="h-4 w-4" /> },
  ],
  LIBRARIAN: [
    { label: "Dashboard", href: "/librarian", icon: <LayoutDashboard className="h-4 w-4" /> },
    { label: "Book Inventory", href: "/librarian/books", icon: <BookOpen className="h-4 w-4" /> },
    { label: "Scan & Circulation", href: "/librarian/circulation", icon: <ScanBarcode className="h-4 w-4" /> },
    { label: "Reservations", href: "/librarian/reservations", icon: <BookmarkCheck className="h-4 w-4" /> },
    { label: "Fines Collection", href: "/librarian/fines", icon: <IndianRupee className="h-4 w-4" /> },
    { label: "Student Approvals", href: "/librarian/approvals", icon: <Users className="h-4 w-4" /> },
  ],
  SUPER_ADMIN: [
    { label: "Admin Overview", href: "/admin", icon: <LayoutDashboard className="h-4 w-4" /> },
    { label: "Users & Approvals", href: "/admin/users", icon: <Users className="h-4 w-4" /> },
    { label: "Books & Inventory", href: "/admin/books", icon: <BookOpen className="h-4 w-4" /> },
    { label: "Policies & Fines", href: "/admin/policies", icon: <Settings className="h-4 w-4" /> },
    { label: "Audit & Security", href: "/admin/audit", icon: <ShieldCheck className="h-4 w-4" /> },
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

  const navItems = ROLE_NAV[role] ?? [];

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar (pinned full viewport height so Sign Out never scrolls away) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-[100dvh] w-64 flex-col bg-navy-900 text-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:shrink-0 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-navy-800 px-5 py-4">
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
            className="rounded p-1 text-blue-200 hover:bg-navy-800 lg:hidden"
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
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-navy-700 text-white"
                    : "text-blue-100/80 hover:bg-navy-800 hover:text-white"
                }`}
              >
                {item.icon}
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-navy-800 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="mb-3 rounded-lg bg-navy-800/70 p-3">
            <p className="truncate text-sm font-semibold">{user.fullName}</p>
            <p className="truncate text-xs text-blue-200/80">{user.email}</p>
            <span className="mt-1.5 inline-block rounded bg-navy-700 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-100">
              {role.replace("_", " ")}
            </span>
          </div>
          <button
            onClick={logout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-navy-700 px-3 py-2 text-sm font-medium text-blue-100 transition hover:bg-navy-800"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-slate-900 dark:text-white">
                Bipradas Pal Chowdhury Institute of Technology
              </h1>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                Central Library Management System
              </p>
            </div>
          </div>

          <button
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
            className="shrink-0 rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        <main className="flex-1 p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}