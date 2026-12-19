"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth, getPortalHome } from "@/context/AuthContext";

export default function HomePage() {
  const { user, loading, getRoleName } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const role = getRoleName();
    if (user && role) {
      router.replace(getPortalHome(role));
    } else {
      router.replace("/login");
    }
  }, [user, loading, getRoleName, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
      <div className="text-center">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-navy-700 border-t-transparent" />
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
          Loading BPCIT Central Library...
        </p>
      </div>
    </div>
  );
}
