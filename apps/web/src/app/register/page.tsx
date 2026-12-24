"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { RoleSelectionScreen } from "@/components/RoleSelectionScreen";

function RegisterRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRole = searchParams.get("role")?.trim().toLowerCase();

  useEffect(() => {
    if (rawRole === "student" || rawRole === "librarian" || rawRole === "admin") {
      router.replace(`/login?role=${rawRole}&mode=register`);
    }
  }, [rawRole, router]);

  if (rawRole === "student" || rawRole === "librarian" || rawRole === "admin") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-900 dark:bg-[#060d1f] dark:text-white">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  return <RoleSelectionScreen />;
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-900 dark:bg-[#060d1f] dark:text-white">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
        </div>
      }
    >
      <RegisterRedirect />
    </Suspense>
  );
}
