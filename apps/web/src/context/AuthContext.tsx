"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import type { LoginRole } from "@bpcit-clms/shared";
import { apiFetch, clearApiCache } from "@/lib/api";

const USER_CACHE_KEY = "bpcit_user_cache";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  profilePhotoUrl?: string;
  role: { name: "STUDENT" | "FACULTY" | "LIBRARIAN" | "ADMIN" | "SUPER_ADMIN" } | string;
  status: string;
  studentProfile?: {
    studentCode: string;
    enrollmentNumber: string;
    academicYear: string;
    admissionYear?: number | null;
    admissionSemester?: number | null;
    classRollNumber?: string | null;
    studentBarcodeValue?: string | null;
    maxBorrowLimit: number;
    department?: { code: string; name: string };
    course?: { code: string; name: string };
    semester?: { number: number; name: string };
  };
  librarianProfile?: {
    employeeCode: string;
    designation: string;
    branch?: { code: string; name: string };
  };
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (identifier: string, password: string, role?: LoginRole) => Promise<void>;
  logout: () => Promise<void>;
  getRoleName: () => string | null;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  login: async () => {},
  logout: async () => {},
  getRoleName: () => null,
});

export function getPortalHome(role: string): string {
  switch (role) {
    case "SUPER_ADMIN":
    case "ADMIN":
      return "/admin";
    case "LIBRARIAN":
      return "/librarian";
    default:
      return "/student";
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const loadUser = useCallback(async () => {
    const token = sessionStorage.getItem("bpcit_access_token");
    if (!token) {
      sessionStorage.removeItem(USER_CACHE_KEY);
      setLoading(false);
      return;
    }

    // Hydrate cached user immediately so page refreshes feel instant
    const cachedRaw = sessionStorage.getItem(USER_CACHE_KEY);
    if (cachedRaw) {
      try {
        setUser(JSON.parse(cachedRaw) as AuthUser);
        setLoading(false);
      } catch {
        sessionStorage.removeItem(USER_CACHE_KEY);
      }
    }

    // Validate & refresh user profile in the background
    try {
      const res = await apiFetch<AuthUser>("/auth/me", { skipCache: true });
      setUser(res.data);
      sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify(res.data));
    } catch {
      sessionStorage.removeItem("bpcit_access_token");
      sessionStorage.removeItem("bpcit_refresh_token");
      sessionStorage.removeItem(USER_CACHE_KEY);
      clearApiCache();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const login = async (identifier: string, password: string, role?: LoginRole) => {
    const trimmed = identifier.trim();
    const res = await apiFetch<{
      accessToken: string;
      refreshToken: string;
      user: AuthUser;
    }>("/auth/login", {
      method: "POST",
      skipAuth: true,
      body: JSON.stringify({
        identifier: trimmed,
        ...(trimmed.includes("@") ? { email: trimmed } : {}),
        password,
        ...(role ? { role } : {}),
      }),
    });

    clearApiCache();
    sessionStorage.setItem("bpcit_access_token", res.data.accessToken);
    sessionStorage.setItem("bpcit_refresh_token", res.data.refreshToken);
    sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify(res.data.user));
    setUser(res.data.user);
    setLoading(false);

    // Fetch full profile silently in background if login response omitted nested relations
    void apiFetch<AuthUser>("/auth/me", { skipCache: true })
      .then((meRes) => {
        setUser(meRes.data);
        sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify(meRes.data));
      })
      .catch(() => {});

    const roleName =
      typeof res.data.user.role === "string" ? res.data.user.role : res.data.user.role.name;
    router.push(getPortalHome(roleName));
  };

  const logout = async () => {
    const refreshToken = sessionStorage.getItem("bpcit_refresh_token");
    if (refreshToken) {
      try {
        await apiFetch("/auth/logout", {
          method: "POST",
          body: JSON.stringify({ refreshToken }),
        });
      } catch {
        // Proceed with client logout even if token already expired
      }
    }
    sessionStorage.removeItem("bpcit_access_token");
    sessionStorage.removeItem("bpcit_refresh_token");
    sessionStorage.removeItem(USER_CACHE_KEY);
    clearApiCache();
    setUser(null);
    router.push("/login");
  };

  const getRoleName = () => {
    if (!user) return null;
    return typeof user.role === "string" ? user.role : user.role.name;
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, getRoleName }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
