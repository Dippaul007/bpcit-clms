import { prisma } from "../config/prisma";

export interface LibraryPolicies {
  studentMaxBorrowLimit: number;
  facultyMaxBorrowLimit: number;
  studentBorrowDays: number;
  facultyBorrowDays: number;
  maxRenewals: number;
  gracePeriodDays: number;
  studentDailyFineInr: number;
  facultyDailyFineInr: number;
  maxFinePerBookInr: number;
  reservationExpiryHours: number;
}

const DEFAULTS: LibraryPolicies = {
  studentMaxBorrowLimit: 6,
  facultyMaxBorrowLimit: 10,
  studentBorrowDays: 14,
  facultyBorrowDays: 30,
  maxRenewals: 2,
  gracePeriodDays: 1,
  studentDailyFineInr: 5,
  facultyDailyFineInr: 0,
  maxFinePerBookInr: 500,
  reservationExpiryHours: 48,
};

export async function getLibraryPolicies(): Promise<LibraryPolicies> {
  const rows = await prisma.systemSetting.findMany();
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const num = (key: string, fallback: number) => {
    const val = Number(map.get(key));
    return Number.isFinite(val) ? val : fallback;
  };

  return {
    studentMaxBorrowLimit: num("student_max_borrow_limit", DEFAULTS.studentMaxBorrowLimit),
    facultyMaxBorrowLimit: num("faculty_max_borrow_limit", DEFAULTS.facultyMaxBorrowLimit),
    studentBorrowDays: num("student_borrow_days", DEFAULTS.studentBorrowDays),
    facultyBorrowDays: num("faculty_borrow_days", DEFAULTS.facultyBorrowDays),
    maxRenewals: num("max_renewals", DEFAULTS.maxRenewals),
    gracePeriodDays: num("grace_period_days", DEFAULTS.gracePeriodDays),
    studentDailyFineInr: num("student_daily_fine_inr", DEFAULTS.studentDailyFineInr),
    facultyDailyFineInr: num("faculty_daily_fine_inr", DEFAULTS.facultyDailyFineInr),
    maxFinePerBookInr: num("max_fine_per_book_inr", DEFAULTS.maxFinePerBookInr),
    reservationExpiryHours: num("reservation_expiry_hours", DEFAULTS.reservationExpiryHours),
  };
}

/**
 * Pure configurable fine calculation (tested independently in Vitest).
 */
export function calculateOverdueFine(params: {
  dueDate: Date;
  returnDate: Date;
  gracePeriodDays: number;
  dailyRateInr: number;
  maxFineInr: number;
}): { overdueDays: number; chargeableDays: number; fineAmount: number } {
  const msPerDay = 1000 * 60 * 60 * 24;
  const diffMs = params.returnDate.getTime() - params.dueDate.getTime();
  if (diffMs <= 0) {
    return { overdueDays: 0, chargeableDays: 0, fineAmount: 0 };
  }

  const overdueDays = Math.ceil(diffMs / msPerDay);
  const chargeableDays = Math.max(0, overdueDays - params.gracePeriodDays);
  const rawFine = chargeableDays * params.dailyRateInr;
  const fineAmount = Math.min(rawFine, params.maxFineInr);

  return { overdueDays, chargeableDays, fineAmount };
}
