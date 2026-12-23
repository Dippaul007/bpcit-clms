import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { ApiError } from "../utils/apiError";

export const OTP_EXPIRY_MINUTES = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_MAX_ATTEMPTS = 5;
export const REGISTRATION_PURPOSE = "STUDENT_REGISTRATION";
export const LIBRARIAN_REGISTRATION_PURPOSE = "LIBRARIAN_REGISTRATION";
export const ADMIN_REGISTRATION_PURPOSE = "ADMIN_REGISTRATION";

export function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(email: string, otp: string): string {
  return crypto
    .createHash("sha256")
    .update(`${email.trim().toLowerCase()}:${otp.trim()}`)
    .digest("hex");
}

export function timingSafeHashEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Creates or refreshes a hashed OTP record with a 5-minute expiry and 60s resend cooldown.
 * Returns the plaintext OTP strictly for passing to the email transport layer — never to API callers or logs.
 */
export async function issueRegistrationOtp(params: {
  email: string;
  pendingData: Prisma.InputJsonValue;
  ipAddress?: string;
  purpose?: string;
}): Promise<{ otp: string; expiresAt: Date }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const purpose = params.purpose || REGISTRATION_PURPOSE;
  const now = Date.now();

  const existing = await prisma.emailOtpVerification.findFirst({
    where: {
      email: normalizedEmail,
      purpose,
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });

  if (existing) {
    const elapsedSeconds = (now - existing.lastSentAt.getTime()) / 1000;
    if (elapsedSeconds < OTP_RESEND_COOLDOWN_SECONDS) {
      const waitSeconds = Math.ceil(OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds);
      throw ApiError.badRequest(`Please wait ${waitSeconds} second(s) before requesting a new OTP.`);
    }
  }

  const otp = generateSixDigitOtp();
  const otpHash = hashOtp(normalizedEmail, otp);
  const expiresAt = new Date(now + OTP_EXPIRY_MINUTES * 60 * 1000);

  if (existing) {
    await prisma.emailOtpVerification.update({
      where: { id: existing.id },
      data: {
        otpHash,
        attempts: 0,
        expiresAt,
        lastSentAt: new Date(now),
        pendingData: params.pendingData,
        ipAddress: params.ipAddress,
      },
    });
  } else {
    await prisma.emailOtpVerification.create({
      data: {
        email: normalizedEmail,
        purpose,
        otpHash,
        attempts: 0,
        maxAttempts: OTP_MAX_ATTEMPTS,
        expiresAt,
        lastSentAt: new Date(now),
        pendingData: params.pendingData,
        ipAddress: params.ipAddress,
      },
    });
  }

  return { otp, expiresAt };
}

/**
 * Verifies a 6-digit OTP and marks it consumed atomically.
 * Returns the stored pending registration payload.
 */
export async function verifyAndConsumeRegistrationOtp(
  email: string,
  otp: string,
  purpose: string = REGISTRATION_PURPOSE
) {
  const normalizedEmail = email.trim().toLowerCase();

  const record = await prisma.emailOtpVerification.findFirst({
    where: {
      email: normalizedEmail,
      purpose,
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!record) {
    throw ApiError.badRequest("Invalid or expired verification code.");
  }

  if (record.expiresAt < new Date()) {
    throw ApiError.badRequest("Verification code has expired. Please request a new OTP.");
  }

  if (record.attempts >= record.maxAttempts) {
    throw ApiError.locked(
      "Maximum OTP verification attempts exceeded. Please request a new OTP after cooldown."
    );
  }

  const candidateHash = hashOtp(normalizedEmail, otp);
  const isMatch = timingSafeHashEquals(record.otpHash, candidateHash);

  if (!isMatch) {
    await prisma.emailOtpVerification.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    const remaining = Math.max(0, record.maxAttempts - (record.attempts + 1));
    throw ApiError.unauthorized(
      remaining > 0
        ? `Invalid verification code. ${remaining} attempt(s) remaining.`
        : "Invalid verification code. Maximum attempts reached; please request a new OTP."
    );
  }

  await prisma.emailOtpVerification.update({
    where: { id: record.id },
    data: { consumedAt: new Date() },
  });

  return record;
}

/**
 * Re-issues an OTP for an existing unconsumed registration request (enforcing 60s cooldown).
 */
export async function refreshPendingRegistrationOtp(
  email: string,
  ipAddress?: string,
  purpose: string = REGISTRATION_PURPOSE
) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await prisma.emailOtpVerification.findFirst({
    where: {
      email: normalizedEmail,
      purpose,
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!existing || !existing.pendingData) {
    throw ApiError.badRequest("No pending registration found for this email.");
  }

  const elapsedSeconds = (Date.now() - existing.lastSentAt.getTime()) / 1000;
  if (elapsedSeconds < OTP_RESEND_COOLDOWN_SECONDS) {
    const waitSeconds = Math.ceil(OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds);
    throw ApiError.badRequest(`Please wait ${waitSeconds} second(s) before resending the OTP.`);
  }

  const otp = generateSixDigitOtp();
  const otpHash = hashOtp(normalizedEmail, otp);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  await prisma.emailOtpVerification.update({
    where: { id: existing.id },
    data: {
      otpHash,
      attempts: 0,
      expiresAt,
      lastSentAt: new Date(),
      ipAddress: ipAddress ?? existing.ipAddress,
    },
  });

  const pending = existing.pendingData as { fullName?: string };
  return { otp, expiresAt, fullName: pending.fullName || "Student" };
}
