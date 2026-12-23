import { env } from "../config/env";
import { ApiError } from "../utils/apiError";

export function isSmtpConfigured(): boolean {
  return Boolean(env.SMTP_HOST && env.SMTP_PORT && env.SMTP_USER && env.SMTP_PASS && env.EMAIL_FROM);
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

function createTransporter(): SmtpTransporter {
  if (!isSmtpConfigured()) {
    throw new ApiError(
      503,
      "Email OTP service is not configured yet. Please set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and EMAIL_FROM on the server."
    );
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

  return nodemailerModule.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: Boolean(env.SMTP_SECURE),
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });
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
  const transporter = createTransporter();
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

  await transporter.sendMail({
    from: env.EMAIL_FROM!,
    to: params.to,
    subject,
    text,
    html,
  });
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
  const transporter = createTransporter();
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

  await transporter.sendMail({
    from: env.EMAIL_FROM!,
    to: params.to,
    subject,
    text,
    html,
  });
}
