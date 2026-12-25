import { env } from "../config/env";
import { ApiError } from "../utils/apiError";

function getBrevoApiKey(): string | undefined {
  return process.env.BREVO_API_KEY?.trim() || undefined;
}

function getResendApiKey(): string | undefined {
  return process.env.RESEND_API_KEY?.trim() || undefined;
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    getBrevoApiKey() ||
      getResendApiKey() ||
      (env.SMTP_HOST && env.SMTP_PORT && env.SMTP_USER && env.SMTP_PASS && env.EMAIL_FROM)
  );
}

interface SmtpTransporter {
  sendMail(options: {
    from: string;
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<unknown>;
}

let cachedTransporter: SmtpTransporter | null = null;
let cachedTransportKey = "";

function createTransporter(): SmtpTransporter {
  if (!env.SMTP_HOST || !env.SMTP_PORT || !env.SMTP_USER || !env.SMTP_PASS || !env.EMAIL_FROM) {
    throw new ApiError(
      503,
      "Email OTP service is not configured yet. Set RESEND_API_KEY (recommended on Railway) or SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and EMAIL_FROM on the server."
    );
  }

  const key = `${env.SMTP_HOST}:${env.SMTP_PORT}:${env.SMTP_SECURE}:${env.SMTP_USER}`;
  if (cachedTransporter && cachedTransportKey === key) {
    return cachedTransporter;
  }

  // Loaded dynamically so existing builds without nodemailer installed still compile cleanly
  let nodemailerModule: { createTransport: (config: unknown) => SmtpTransporter };
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    nodemailerModule = require("nodemailer");
  } catch {
    throw new ApiError(
      503,
      "Email transport library (nodemailer) is not installed on the server. Run: npm --workspace=apps/api install nodemailer @types/nodemailer"
    );
  }

  cachedTransporter = nodemailerModule.createTransport({
    pool: true,
    maxConnections: 3,
    maxMessages: 50,
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: Boolean(env.SMTP_SECURE),
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });
  cachedTransportKey = key;
  return cachedTransporter;
}

async function deliverEmail(options: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<void> {
  // 1. Free & no custom domain needed: Brevo HTTPS API (300 emails/day, port 443)
  const brevoApiKey = getBrevoApiKey();
  if (brevoApiKey) {
    const senderEmail =
      process.env.BREVO_SENDER_EMAIL?.trim() ||
      env.SMTP_USER?.trim() ||
      "";
    const senderName =
      process.env.BREVO_SENDER_NAME?.trim() || "HETC Central Library";
    if (!senderEmail) {
      throw new ApiError(
        503,
        "Please set BREVO_SENDER_EMAIL in Railway Variables to your verified Gmail address."
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoApiKey,
          "Content-Type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: options.to }],
          subject: options.subject,
          textContent: options.text,
          htmlContent: options.html,
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const errText = await response.text().catch(() => "Unknown Brevo error");
        throw new ApiError(502, `Email delivery failed: ${errText}`);
      }
      return;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(504, "Email service timed out. Please try again.");
    } finally {
      clearTimeout(timer);
    }
  }

  const resendApiKey = getResendApiKey();
  const rawFrom = process.env.RESEND_FROM?.trim() || env.EMAIL_FROM || "";
  const isConsumerDomain = /@(gmail|yahoo|outlook|hotmail)\./i.test(rawFrom);
  const fromAddress =
    !rawFrom || isConsumerDomain
      ? "HETC Central Library <onboarding@resend.dev>"
      : rawFrom;

  // Fastest path (~200ms over HTTPS port 443 — never blocked on Railway)
  if (resendApiKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [options.to],
          subject: options.subject,
          text: options.text,
          html: options.html,
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const errText = await response.text().catch(() => "Unknown Resend error");
        throw new ApiError(502, `Email delivery failed: ${errText}`);
      }
      return;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(504, "Email service timed out. Please try again.");
    } finally {
      clearTimeout(timer);
    }
  }

  // Fallback: pooled SMTP with strict 8-10s timeout so requests never hang forever
  const transporter = createTransporter();
  try {
    await transporter.sendMail({
      from: env.EMAIL_FROM!,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "SMTP error";
    const isTimeout = /timeout|ETIMEDOUT|ECONNREFUSED|ENETUNREACH/i.test(message);
    if (isTimeout) {
      throw new ApiError(
        504,
        "SMTP connection timed out (Railway often blocks outbound SMTP ports 465/587). Add RESEND_API_KEY in Railway Variables for instant HTTPS email delivery."
      );
    }
    throw new ApiError(502, `Failed to send email: ${message}`);
  }
}

/**
 * Sends a college-branded 6-digit OTP email for new student registration.
 * Never logs or returns the OTP value.
 */
export async function sendRegistrationOtpEmail(params: {
  to: string;
  fullName: string;
  otp: string;
  expiresInMinutes: number;
}): Promise<void> {
  const safeName = params.fullName.replace(/[<>]/g, "");

  const subject = "HETC Central Library — Verify Your Registration OTP";
  const text = [
    `Hello ${safeName},`,
    "",
    "Thank you for registering with the HETC Central Library Management System.",
    `Your 6-digit verification OTP is: ${params.otp}`,
    "",
    `This OTP will expire in ${params.expiresInMinutes} minutes and can only be used once.`,
    "If you did not request this registration, please ignore this email.",
    "",
    "— HETC Central Library",
    "Hooghly Engineering and Technology College",
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #1e3a8a; color: #ffffff; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 18px;">HETC Central Library</h2>
        <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.9;">Hooghly Engineering and Technology College</p>
      </div>
      <div style="padding: 24px; color: #0f172a;">
        <p style="margin: 0 0 12px;">Hello <strong>${safeName}</strong>,</p>
        <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5;">
          Use the following one-time verification code to complete your student library registration:
        </p>
        <div style="background: #f1f5f9; border: 1px dashed #64748b; border-radius: 8px; padding: 16px; text-align: center; margin: 20px 0;">
          <span style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #1e3a8a;">${params.otp}</span>
        </div>
        <p style="margin: 0 0 8px; font-size: 13px; color: #475569;">
          This code expires in <strong>${params.expiresInMinutes} minutes</strong> and can only be used once.
        </p>
        <p style="margin: 0; font-size: 12px; color: #64748b;">
          If you did not initiate this request, you can safely ignore this email.
        </p>
      </div>
    </div>
  `;

  await deliverEmail({ to: params.to, subject, text, html });
}

/**
 * Sends a college-branded 6-digit OTP email for password reset
 * (supported for Student, Librarian, and Admin accounts).
 */
export async function sendPasswordResetOtpEmail(params: {
  to: string;
  fullName: string;
  otp: string;
  expiresInMinutes: number;
}): Promise<void> {
  const safeName = params.fullName.replace(/[<>]/g, "");

  const subject = "HETC Central Library — Password Reset OTP";
  const text = [
    `Hello ${safeName},`,
    "",
    "We received a request to reset your HETC Central Library account password.",
    `Your 6-digit password reset OTP is: ${params.otp}`,
    "",
    `This OTP will expire in ${params.expiresInMinutes} minutes and can only be used once.`,
    "If you did not request a password reset, please ignore this email and your password will stay unchanged.",
    "",
    "— HETC Central Library",
    "Hooghly Engineering and Technology College",
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #1e3a8a; color: #ffffff; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 18px;">HETC Central Library</h2>
        <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.9;">Password Reset Verification</p>
      </div>
      <div style="padding: 24px; color: #0f172a;">
        <p style="margin: 0 0 12px;">Hello <strong>${safeName}</strong>,</p>
        <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5;">
          Use this one-time verification code to verify your identity and set a new password:
        </p>
        <div style="background: #f1f5f9; border: 1px dashed #64748b; border-radius: 8px; padding: 16px; text-align: center; margin: 20px 0;">
          <span style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #1e3a8a;">${params.otp}</span>
        </div>
        <p style="margin: 0 0 8px; font-size: 13px; color: #475569;">
          This code expires in <strong>${params.expiresInMinutes} minutes</strong> and can only be used once.
        </p>
        <p style="margin: 0; font-size: 12px; color: #64748b;">
          If you did not request a password reset, you can safely ignore this email.
        </p>
      </div>
    </div>
  `;

  await deliverEmail({ to: params.to, subject, text, html });
}

function formatReminderDate(date: Date): string {
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Sends a college-branded reminder email for a borrowed book due soon.
 */
export async function sendDueSoonReminderEmail(params: {
  to: string;
  fullName: string;
  bookTitle: string;
  copyCode: string;
  receiptCode: string;
  dueDate: Date;
  daysRemaining: number;
}): Promise<void> {
  const safeName = escapeHtml(params.fullName);
  const safeTitle = escapeHtml(params.bookTitle);
  const safeCopy = escapeHtml(params.copyCode);
  const safeReceipt = escapeHtml(params.receiptCode);
  const dueStr = formatReminderDate(params.dueDate);
  const dueLabel =
    params.daysRemaining <= 0
      ? "today"
      : params.daysRemaining === 1
      ? "tomorrow"
      : `in ${params.daysRemaining} days`;

  const subject = `HETC Central Library — Reminder: "${params.bookTitle}" due ${dueLabel}`;
  const text = [
    `Hello ${params.fullName},`,
    "",
    `This is a friendly reminder that your borrowed book is due ${dueLabel} (${dueStr}).`,
    "",
    `Book Title: ${params.bookTitle}`,
    `Copy Code: ${params.copyCode}`,
    `Issue Receipt: ${params.receiptCode}`,
    `Due Date: ${dueStr}`,
    "",
    "Please return or renew the book at the HETC Central Library before the due date to avoid overdue fines.",
    "",
    "— HETC Central Library",
    "Hooghly Engineering and Technology College",
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #0F1E4D; color: #ffffff; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 18px;">HETC Central Library</h2>
        <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.9;">Upcoming Return Reminder</p>
      </div>
      <div style="padding: 24px; color: #0f172a;">
        <p style="margin: 0 0 12px;">Hello <strong>${safeName}</strong>,</p>
        <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5;">
          Your borrowed book is due <strong>${dueLabel}</strong> (<strong>${dueStr}</strong>). Please return or renew it on time to avoid overdue fines.
        </p>
        <div style="background: #f1f5f9; border-left: 4px solid #0F1E4D; border-radius: 6px; padding: 14px 16px; margin: 16px 0; font-size: 13px; line-height: 1.6;">
          <div><strong>Book:</strong> ${safeTitle}</div>
          <div><strong>Copy Code:</strong> ${safeCopy}</div>
          <div><strong>Receipt:</strong> ${safeReceipt}</div>
          <div><strong>Due Date:</strong> ${dueStr}</div>
        </div>
        <p style="margin: 16px 0 0; font-size: 12px; color: #64748b;">
          If you have already returned this book, please ignore this email.
        </p>
      </div>
    </div>
  `;

  await deliverEmail({ to: params.to, subject, text, html });
}

/**
 * Sends a college-branded overdue alert email with current overdue days and estimated fine.
 */
export async function sendOverdueAlertEmail(params: {
  to: string;
  fullName: string;
  bookTitle: string;
  copyCode: string;
  receiptCode: string;
  dueDate: Date;
  overdueDays: number;
  estimatedFineInr: number;
}): Promise<void> {
  const safeName = escapeHtml(params.fullName);
  const safeTitle = escapeHtml(params.bookTitle);
  const safeCopy = escapeHtml(params.copyCode);
  const safeReceipt = escapeHtml(params.receiptCode);
  const dueStr = formatReminderDate(params.dueDate);
  const fineLine =
    params.estimatedFineInr > 0
      ? `Estimated Fine So Far: INR ${params.estimatedFineInr}`
      : "Estimated Fine So Far: INR 0 (within grace period / exempt)";

  const subject = `HETC Central Library — Overdue Alert: "${params.bookTitle}" (${params.overdueDays} day${params.overdueDays === 1 ? "" : "s"} overdue)`;
  const text = [
    `Hello ${params.fullName},`,
    "",
    `Your borrowed book is overdue by ${params.overdueDays} day(s). Please return it to the HETC Central Library as soon as possible.`,
    "",
    `Book Title: ${params.bookTitle}`,
    `Copy Code: ${params.copyCode}`,
    `Issue Receipt: ${params.receiptCode}`,
    `Due Date: ${dueStr}`,
    fineLine,
    "",
    "— HETC Central Library",
    "Hooghly Engineering and Technology College",
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #991b1b; color: #ffffff; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 18px;">HETC Central Library</h2>
        <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.9;">Overdue Book Alert</p>
      </div>
      <div style="padding: 24px; color: #0f172a;">
        <p style="margin: 0 0 12px;">Hello <strong>${safeName}</strong>,</p>
        <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5;">
          The book below is overdue by <strong>${params.overdueDays} day${params.overdueDays === 1 ? "" : "s"}</strong>. Please return it at the library counter as soon as possible.
        </p>
        <div style="background: #fef2f2; border-left: 4px solid #991b1b; border-radius: 6px; padding: 14px 16px; margin: 16px 0; font-size: 13px; line-height: 1.6;">
          <div><strong>Book:</strong> ${safeTitle}</div>
          <div><strong>Copy Code:</strong> ${safeCopy}</div>
          <div><strong>Receipt:</strong> ${safeReceipt}</div>
          <div><strong>Due Date:</strong> ${dueStr}</div>
          <div><strong>${fineLine}</strong></div>
        </div>
        <p style="margin: 16px 0 0; font-size: 12px; color: #64748b;">
          If you have already returned this book, please disregard this notice or contact the librarian.
        </p>
      </div>
    </div>
  `;

  await deliverEmail({ to: params.to, subject, text, html });
}

/**
 * Sends a college-branded holiday closure announcement email to Students, Librarians, and Faculty.
 */
export async function sendHolidayAnnouncementEmail(params: {
  to: string;
  fullName: string;
  holidayName: string;
  holidayDate: Date;
  description?: string | null;
}): Promise<void> {
  const safeName = escapeHtml(params.fullName);
  const safeHoliday = escapeHtml(params.holidayName);
  const dateStr = formatReminderDate(params.holidayDate);
  const safeDesc = params.description?.trim() ? escapeHtml(params.description.trim()) : "";

  const subject = `HETC Central Library — Holiday Notice: ${params.holidayName} (${dateStr})`;
  const text = [
    `Hello ${params.fullName},`,
    "",
    `Please note that the HETC Central Library will remain closed on ${dateStr} on account of ${params.holidayName}.`,
    ...(params.description?.trim() ? ["", params.description.trim()] : []),
    "",
    "Any book due date falling on this holiday is automatically extended to the next working day.",
    "",
    "— HETC Central Library",
    "Hooghly Engineering and Technology College",
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #0F1E4D; color: #ffffff; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 18px;">HETC Central Library</h2>
        <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.9;">Library Holiday Notice</p>
      </div>
      <div style="padding: 24px; color: #0f172a;">
        <p style="margin: 0 0 12px;">Hello <strong>${safeName}</strong>,</p>
        <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5;">
          Please note that the HETC Central Library will remain closed on the date below:
        </p>
        <div style="background: #f1f5f9; border-left: 4px solid #0F1E4D; border-radius: 6px; padding: 14px 16px; margin: 16px 0; font-size: 13px; line-height: 1.6;">
          <div><strong>Holiday:</strong> ${safeHoliday}</div>
          <div><strong>Date:</strong> ${dateStr}</div>
          ${safeDesc ? `<div><strong>Note:</strong> ${safeDesc}</div>` : ""}
        </div>
        <p style="margin: 16px 0 0; font-size: 12px; color: #64748b;">
          Book due dates falling on this holiday are automatically shifted to the next working day.
        </p>
      </div>
    </div>
  `;

  await deliverEmail({ to: params.to, subject, text, html });
}
