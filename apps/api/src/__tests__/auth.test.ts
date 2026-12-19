import { describe, it, expect } from "vitest";
import { loginSchema, registerStudentSchema } from "@bpcit-clms/shared";
import {
  hashToken,
  signAccessToken,
  verifyAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../utils/jwt";
import { authorizeRoles } from "../middleware/auth";
import { RoleName } from "@prisma/client";
import { ApiError } from "../utils/apiError";

describe("Phase 2: Authentication & RBAC Unit Tests", () => {
  it("validates strong passwords and rejects weak passwords in registration schema", () => {
    const valid = registerStudentSchema.safeParse({
      fullName: "Ritwik Das",
      email: "ritwik@bpcit.ac.in",
      password: "Password123",
      phone: "9876543210",
      enrollmentNumber: "D242501001",
      departmentId: "dept_cst",
      courseId: "course_dip_cst",
      semesterId: "sem_5",
      academicYear: "2026-2027",
    });
    expect(valid.success).toBe(true);

    const weak = registerStudentSchema.safeParse({
      fullName: "Ritwik Das",
      email: "ritwik@bpcit.ac.in",
      password: "weak",
      phone: "9876543210",
      enrollmentNumber: "D242501001",
      departmentId: "dept_cst",
      courseId: "course_dip_cst",
      semesterId: "sem_5",
      academicYear: "2026-2027",
    });
    expect(weak.success).toBe(false);
  });

  it("normalizes login email to lowercase", () => {
    const parsed = loginSchema.parse({
      email: "  Student1@BPCIT.AC.IN ",
      password: "Password123",
    });
    expect(parsed.email).toBe("student1@bpcit.ac.in");
  });

  it("signs and verifies JWT access and refresh tokens", () => {
    process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://localhost:5432/test";
    process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "test_access_secret_123456";
    process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "test_refresh_secret_123456";

    const access = signAccessToken({ sub: "user_1", role: "STUDENT", email: "s@bpcit.ac.in" });
    const decodedAccess = verifyAccessToken(access);
    expect(decodedAccess.sub).toBe("user_1");
    expect(decodedAccess.role).toBe("STUDENT");

    const refresh = signRefreshToken({ sub: "user_1", sessionId: "sess_1" });
    const decodedRefresh = verifyRefreshToken(refresh);
    expect(decodedRefresh.sessionId).toBe("sess_1");
  });

  it("hashes tokens deterministically with SHA-256", () => {
    const h1 = hashToken("my-secret-token");
    const h2 = hashToken("my-secret-token");
    expect(h1).toBe(h2);
    expect(h1).not.toBe("my-secret-token");
    expect(h1.length).toBe(64);
  });

  it("enforces RBAC roles in authorizeRoles middleware", () => {
    const middleware = authorizeRoles(RoleName.LIBRARIAN, RoleName.SUPER_ADMIN);

    let capturedError: unknown = null;
    const mockReq = {
      user: {
        id: "u1",
        email: "student@bpcit.ac.in",
        fullName: "Student",
        role: RoleName.STUDENT,
        permissions: [],
      },
    } as any;

    middleware(mockReq, {} as any, (err?: unknown) => {
      capturedError = err;
    });

    expect(capturedError).toBeInstanceOf(ApiError);
    expect((capturedError as ApiError).statusCode).toBe(403);
  });
});
