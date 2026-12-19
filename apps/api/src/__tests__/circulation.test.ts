import { describe, it, expect } from "vitest";
import { calculateOverdueFine } from "../services/settings.service";

describe("Phase 6 & 7: Circulation & Configurable Fine Engine Tests", () => {
  it("returns zero fine when returned on or before due date", () => {
    const due = new Date("2026-12-10T10:00:00Z");
    const returned = new Date("2026-12-10T09:00:00Z");

    const res = calculateOverdueFine({
      dueDate: due,
      returnDate: returned,
      gracePeriodDays: 1,
      dailyRateInr: 5,
      maxFineInr: 500,
    });

    expect(res.overdueDays).toBe(0);
    expect(res.fineAmount).toBe(0);
  });

  it("respects configurable grace period before charging fines", () => {
    const due = new Date("2026-12-10T10:00:00Z");
    const returned = new Date("2026-12-11T10:00:00Z"); // 1 day late = within 1-day grace period

    const res = calculateOverdueFine({
      dueDate: due,
      returnDate: returned,
      gracePeriodDays: 1,
      dailyRateInr: 5,
      maxFineInr: 500,
    });

    expect(res.overdueDays).toBe(1);
    expect(res.chargeableDays).toBe(0);
    expect(res.fineAmount).toBe(0);
  });

  it("calculates overdue fine accurately after grace period", () => {
    const due = new Date("2026-12-01T10:00:00Z");
    const returned = new Date("2026-12-06T10:00:00Z"); // 5 days overdue, 1 grace = 4 chargeable * ₹5 = ₹20

    const res = calculateOverdueFine({
      dueDate: due,
      returnDate: returned,
      gracePeriodDays: 1,
      dailyRateInr: 5,
      maxFineInr: 500,
    });

    expect(res.overdueDays).toBe(5);
    expect(res.chargeableDays).toBe(4);
    expect(res.fineAmount).toBe(20);
  });

  it("caps overdue fine at configurable maxFineInr", () => {
    const due = new Date("2026-01-01T10:00:00Z");
    const returned = new Date("2026-09-01T10:00:00Z"); // 243 days overdue

    const res = calculateOverdueFine({
      dueDate: due,
      returnDate: returned,
      gracePeriodDays: 1,
      dailyRateInr: 5,
      maxFineInr: 500,
    });

    expect(res.fineAmount).toBe(500);
  });
});
