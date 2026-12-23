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
      process.env.BREVO_SENDER_NAME?.trim() || "BPCIT Central Library";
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
      ? "BPCIT Central Library <onboarding@resend.dev>"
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

  const subject = "BPCIT Central Library — Verify Your Registration OTP";
  const text = [
    `Hello ${safeName},`,
    "",
    "Thank you for registering with the BPCIT Central Library Management System.",
    `Your 6-digit verification OTP is: ${params.otp}`,
    "",
    `This OTP will expire in ${params.expiresInMinutes} minutes and can only be used once.`,
    "If you did not request this registration, please ignore this email.",
    "",
    "— BPCIT Central Library",
    "Bipradas Pal Chowdhury Institute of Technology",
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #1e3a8a; color: #ffffff; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 18px;">BPCIT Central Library</h2>
        <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.9;">Bipradas Pal Chowdhury Institute of Technology</p>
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

  const subject = "BPCIT Central Library — Password Reset OTP";
  const text = [
    `Hello ${safeName},`,
    "",
    "We received a request to reset your BPCIT Central Library account password.",
    `Your 6-digit password reset OTP is: ${params.otp}`,
    "",
    `This OTP will expire in ${params.expiresInMinutes} minutes and can only be used once.`,
    "If you did not request a password reset, please ignore this email and your password will stay unchanged.",
    "",
    "— BPCIT Central Library",
    "Bipradas Pal Chowdhury Institute of Technology",
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #1e3a8a; color: #ffffff; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 18px;">BPCIT Central Library</h2>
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
