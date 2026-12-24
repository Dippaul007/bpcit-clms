import { AccountStatus, BorrowStatus, NotificationChannel, NotificationType, RoleName } from "@prisma/client";
import { prisma } from "../config/prisma";
import { isSmtpConfigured, sendDueSoonReminderEmail, sendOverdueAlertEmail } from "./email.service";
import { sendInAppNotification } from "./notification.service";
import { calculateOverdueFine, getLibraryPolicies } from "./settings.service";

export interface ReminderSweepResult {
  checkedLoans: number;
  markedOverdue: number;
  dueSoonSent: number;
  overdueSent: number;
  skippedDuplicate: number;
  failed: number;
  dryRun: boolean;
  emailConfigured: boolean;
  ranAt: string;
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

let isSweepRunning = false;
let schedulerTimer: NodeJS.Timeout | null = null;
let lastScheduledDateKey = "";

function getIstDateKey(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return ist.toISOString().slice(0, 10); // YYYY-MM-DD in IST
}

function getIstHour(date: Date): number {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return ist.getUTCHours();
}

function startOfIstDayUtc(date: Date): Date {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - IST_OFFSET_MS);
}

/**
 * Checks active/overdue loans, updates BorrowStatus to OVERDUE when past due,
 * and sends deduplicated due-soon & overdue email reminders via Brevo (plus in-app alerts).
 */
export async function runDueAndOverdueReminders(options?: {
  dueSoonDays?: number;
  dryRun?: boolean;
}): Promise<ReminderSweepResult> {
  const now = new Date();
  const dryRun = Boolean(options?.dryRun);
  const dueSoonDays = Math.max(
    0,
    Number.isFinite(options?.dueSoonDays)
      ? Number(options?.dueSoonDays)
      : Number(process.env.REMINDER_DUE_SOON_DAYS ?? 2) || 2
  );
  const emailConfigured = isSmtpConfigured();

  const result: ReminderSweepResult = {
    checkedLoans: 0,
    markedOverdue: 0,
    dueSoonSent: 0,
    overdueSent: 0,
    skippedDuplicate: 0,
    failed: 0,
    dryRun,
    emailConfigured,
    ranAt: now.toISOString(),
  };

  if (isSweepRunning) {
    console.warn("[reminders] Sweep already running; skipping overlapping run.");
    return result;
  }

  isSweepRunning = true;
  try {
    const policies = await getLibraryPolicies();
    const todayStartUtc = startOfIstDayUtc(now);
    const dueSoonWindowEnd = new Date(todayStartUtc.getTime() + (dueSoonDays + 1) * MS_PER_DAY - 1);

    const activeLoans = await prisma.borrowTransaction.findMany({
      where: {
        status: { in: [BorrowStatus.ACTIVE, BorrowStatus.OVERDUE] },
        returnTransaction: null,
        dueDate: { lte: dueSoonWindowEnd },
        borrower: { status: AccountStatus.ACTIVE },
      },
      include: {
        borrower: {
          select: {
            id: true,
            email: true,
            fullName: true,
            role: { select: { name: true } },
          },
        },
        copy: {
          select: {
            copyCode: true,
            catalog: { select: { title: true } },
          },
        },
      },
    });

    result.checkedLoans = activeLoans.length;

    // Fetch today's already-sent EMAIL notifications once for O(1) deduplication
    const sentToday = await prisma.notification.findMany({
      where: {
        channel: NotificationChannel.EMAIL,
        type: { in: [NotificationType.DUE_REMINDER, NotificationType.OVERDUE_ALERT] },
        createdAt: { gte: todayStartUtc },
      },
      select: { userId: true, type: true, message: true },
    });

    const alreadySent = (userId: string, type: NotificationType, receiptCode: string) =>
      sentToday.some(
        (n) => n.userId === userId && n.type === type && n.message.includes(receiptCode)
      );

    for (const loan of activeLoans) {
      const isOverdue = loan.dueDate.getTime() < now.getTime();
      const bookTitle = loan.copy.catalog.title;
      const copyCode = loan.copy.copyCode;
      const receiptCode = loan.receiptCode;

      if (isOverdue && loan.status === BorrowStatus.ACTIVE) {
        if (!dryRun) {
          await prisma.borrowTransaction.update({
            where: { id: loan.id },
            data: { status: BorrowStatus.OVERDUE },
          });
        }
        result.markedOverdue += 1;
      }

      if (!loan.borrower.email) continue;

      const notificationType = isOverdue
        ? NotificationType.OVERDUE_ALERT
        : NotificationType.DUE_REMINDER;

      if (alreadySent(loan.borrower.id, notificationType, receiptCode)) {
        result.skippedDuplicate += 1;
        continue;
      }

      if (isOverdue) {
        const isFaculty = loan.borrower.role.name === RoleName.FACULTY;
        const { overdueDays, fineAmount } = calculateOverdueFine({
          dueDate: loan.dueDate,
          returnDate: now,
          gracePeriodDays: policies.gracePeriodDays,
          dailyRateInr: isFaculty ? policies.facultyDailyFineInr : policies.studentDailyFineInr,
          maxFineInr: policies.maxFinePerBookInr,
        });

        if (dryRun) {
          result.overdueSent += 1;
          continue;
        }

        try {
          if (emailConfigured) {
            await sendOverdueAlertEmail({
              to: loan.borrower.email,
              fullName: loan.borrower.fullName,
              bookTitle,
              copyCode,
              receiptCode,
              dueDate: loan.dueDate,
              overdueDays,
              estimatedFineInr: fineAmount,
            });

            await prisma.notification.create({
              data: {
                userId: loan.borrower.id,
                type: NotificationType.OVERDUE_ALERT,
                channel: NotificationChannel.EMAIL,
                title: `Overdue: ${bookTitle}`,
                message: `Receipt ${receiptCode} (${copyCode}) is overdue by ${overdueDays} day(s). Est. fine: INR ${fineAmount}.`,
                deliveredAt: new Date(),
              },
            });
          }

          await sendInAppNotification({
            userId: loan.borrower.id,
            type: NotificationType.OVERDUE_ALERT,
            title: `Overdue Book: ${bookTitle}`,
            message: `Copy ${copyCode} (${receiptCode}) is overdue by ${overdueDays} day(s). Please return it soon to minimize fines.`,
          });

          result.overdueSent += 1;
        } catch (err) {
          result.failed += 1;
          console.error(`[reminders] Failed overdue email for ${receiptCode}:`, err);
        }
      } else {
        const daysRemaining = Math.max(
          0,
          Math.ceil((startOfIstDayUtc(loan.dueDate).getTime() - todayStartUtc.getTime()) / MS_PER_DAY)
        );

        if (dryRun) {
          result.dueSoonSent += 1;
          continue;
        }

        try {
          if (emailConfigured) {
            await sendDueSoonReminderEmail({
              to: loan.borrower.email,
              fullName: loan.borrower.fullName,
              bookTitle,
              copyCode,
              receiptCode,
              dueDate: loan.dueDate,
              daysRemaining,
            });

            await prisma.notification.create({
              data: {
                userId: loan.borrower.id,
                type: NotificationType.DUE_REMINDER,
                channel: NotificationChannel.EMAIL,
                title: `Due Soon: ${bookTitle}`,
                message: `Receipt ${receiptCode} (${copyCode}) is due in ${daysRemaining} day(s).`,
                deliveredAt: new Date(),
              },
            });
          }

          await sendInAppNotification({
            userId: loan.borrower.id,
            type: NotificationType.DUE_REMINDER,
            title: `Return Reminder: ${bookTitle}`,
            message: `Copy ${copyCode} (${receiptCode}) is due ${
              daysRemaining === 0 ? "today" : daysRemaining === 1 ? "tomorrow" : `in ${daysRemaining} days`
            }.`,
          });

          result.dueSoonSent += 1;
        } catch (err) {
          result.failed += 1;
          console.error(`[reminders] Failed due-soon email for ${receiptCode}:`, err);
        }
      }
    }

    if (!emailConfigured && activeLoans.length > 0) {
      console.warn(
        "[reminders] BREVO_API_KEY / email provider is not configured; only in-app reminders were logged."
      );
    }

    return result;
  } finally {
    isSweepRunning = false;
  }
}

/**
 * Starts a lightweight daily scheduler (no Redis or external cron needed).
 * Checks every 15 minutes and triggers once per day at REMINDER_HOUR_IST (default 9 AM IST).
 */
export function startReminderScheduler(): void {
  if (process.env.ENABLE_REMINDER_CRON === "false") {
    console.log("[reminders] Daily email reminder scheduler disabled (ENABLE_REMINDER_CRON=false).");
    return;
  }

  const targetHourIst = Math.min(
    23,
    Math.max(0, Number(process.env.REMINDER_HOUR_IST ?? 9) || 9)
  );

  const checkAndRun = () => {
    const now = new Date();
    const dateKey = getIstDateKey(now);
    const hourIst = getIstHour(now);

    try {
      if (hourIst < targetHourIst || lastScheduledDateKey === dateKey) {
        return;
      }

      lastScheduledDateKey = dateKey;
      runDueAndOverdueReminders()
        .then((res) => {
          if (res.dueSoonSent > 0 || res.overdueSent > 0 || res.markedOverdue > 0 || res.failed > 0) {
            console.log(
              `[reminders] Daily sweep (${dateKey}): checked=${res.checkedLoans}, markedOverdue=${res.markedOverdue}, dueSoonSent=${res.dueSoonSent}, overdueSent=${res.overdueSent}, skipped=${res.skippedDuplicate}, failed=${res.failed}`
            );
          }
        })
        .catch((err) => {
          console.warn("[reminders] Daily sweep skipped due to error:", err);
        });
    } catch (err) {
      console.warn("[reminders] Scheduler tick skipped:", err);
    }
  };

  console.log(`[reminders] Daily email reminder scheduler active (target: ${targetHourIst}:00 IST).`);
  // First check 60s after boot (so DB pool & server finish initializing), then every 15 minutes.
  setTimeout(checkAndRun, 60 * 1000).unref();
  schedulerTimer = setInterval(checkAndRun, 15 * 60 * 1000);
  schedulerTimer.unref();
}

export function stopReminderScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
