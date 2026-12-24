"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth, getPortalHome } from "@/context/AuthContext";
import { RoleSelectionScreen } from "@/components/RoleSelectionScreen";

export default function HomePage() {
  const { user, loading, getRoleName } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const role = getRoleName();
    if (user && role) {
      router.replace(getPortalHome(role));
    }
  }, [user, loading, getRoleName, router]);

  if (loading || user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-900 dark:bg-[#060d1f] dark:text-white">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            Loading HETC Central Library...
          </p>
        </div>
      </div>
    );
  }

  return <RoleSelectionScreen />;
}
