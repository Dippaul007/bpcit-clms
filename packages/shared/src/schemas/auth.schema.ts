import { z } from "zod";

export const loginRoleSchema = z.enum(["SUPER_ADMIN", "ADMIN", "ADMIN_PORTAL", "LIBRARIAN", "STUDENT"]);

export const passwordRule = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(100, "Password is too long")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/[0-9]/, "Password must contain at least one number");

export const registerStudentSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email("Valid email address is required").toLowerCase(),
  password: passwordRule,
  phone: z.string().trim().min(10, "Valid phone number is required").max(20),
  enrollmentNumber: z.string().trim().min(4, "Enrollment number is required").max(40).optional(),
  admissionYear: z.coerce.number().int().min(2015).max(2100).optional(),
  admissionSemester: z.coerce.number().int().min(1).max(8).optional(),
  classRollNumber: z.string().trim().min(1, "Class roll number is required").max(20).optional(),
  departmentId: z.string().min(1, "Department is required"),
  courseId: z.string().min(1, "Course is required"),
  semesterId: z.string().min(1, "Semester is required"),
  academicYear: z.string().trim().regex(/^\d{4}-\d{4}$/, "Format must be YYYY-YYYY (e.g. 2026-2027)"),
  guardianPhone: z.string().trim().max(20).optional(),
  address: z.string().trim().max(300).optional(),
});

export const verifyRegistrationOtpSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  otp: z.string().trim().regex(/^\d{6}$/, "OTP must be a 6-digit number"),
});

export const resendRegistrationOtpSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
});

export const loginSchema = z
  .object({
    // Supports either college email OR permanent library enrollment number (e.g. CSE-2024-03-015)
    identifier: z.string().trim().min(3, "Email or enrollment number is required").max(120).optional(),
    // Kept optional for 100% backward compatibility with existing API clients
    email: z.string().trim().email("Valid email is required").toLowerCase().optional(),
    password: z.string().min(1, "Password is required"),
    role: loginRoleSchema.optional(),
  })
  .refine((data) => Boolean((data.identifier && data.identifier.trim().length > 0) || data.email), {
    message: "College email or library enrollment number is required",
    path: ["identifier"],
  });

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, "Refresh token is required"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
});

export const resetPasswordSchema = z
  .object({
    email: z.string().trim().email("Valid email is required").toLowerCase().optional(),
    otp: z.string().trim().regex(/^\d{6}$/, "OTP must be a 6-digit number").optional(),
    token: z.string().min(1, "Reset token is required").optional(),
    newPassword: passwordRule,
  })
  .refine(
    (data) => Boolean((data.email && data.otp) || data.token),
    {
      message: "Provide your email and 6-digit OTP (or a valid reset token)",
      path: ["otp"],
    }
  );

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: passwordRule,
});

export type LoginRole = z.infer<typeof loginRoleSchema>;
export type RegisterStudentInput = z.infer<typeof registerStudentSchema>;
export type VerifyRegistrationOtpInput = z.infer<typeof verifyRegistrationOtpSchema>;
export type ResendRegistrationOtpInput = z.infer<typeof resendRegistrationOtpSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const registerStaffRoleSchema = z.enum(["LIBRARIAN", "ADMIN"]);

export const registerStaffSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email("Valid email address is required").toLowerCase(),
  password: passwordRule,
  phone: z.string().trim().min(10, "Valid phone number is required").max(20),
  role: registerStaffRoleSchema,
  designation: z.string().trim().min(2).max(80).optional(),
});

export const verifyStaffOtpSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  otp: z.string().trim().regex(/^\d{6}$/, "OTP must be a 6-digit number"),
  role: registerStaffRoleSchema,
});

export const resendStaffOtpSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  role: registerStaffRoleSchema,
});

export type RegisterStaffRole = z.infer<typeof registerStaffRoleSchema>;
export type RegisterStaffInput = z.infer<typeof registerStaffSchema>;
export type VerifyStaffOtpInput = z.infer<typeof verifyStaffOtpSchema>;
export type ResendStaffOtpInput = z.infer<typeof resendStaffOtpSchema>;
