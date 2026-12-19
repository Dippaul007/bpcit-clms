export const INSTITUTION = {
  name: "Bipradas Pal Chowdhury Institute of Technology",
  shortName: "BPCIT",
  libraryName: "BPCIT Central Library",
  currency: "INR",
  currencySymbol: "₹",
} as const;

export enum UserRole {
  STUDENT = "STUDENT",
  FACULTY = "FACULTY",
  LIBRARIAN = "LIBRARIAN",
  SUPER_ADMIN = "SUPER_ADMIN",
}

export enum AccountStatus {
  PENDING_APPROVAL = "PENDING_APPROVAL",
  ACTIVE = "ACTIVE",
  SUSPENDED = "SUSPENDED",
  DEACTIVATED = "DEACTIVATED",
}

export enum CopyStatus {
  AVAILABLE = "AVAILABLE",
  ISSUED = "ISSUED",
  RESERVED = "RESERVED",
  DAMAGED = "DAMAGED",
  LOST = "LOST",
  MAINTENANCE = "MAINTENANCE",
  RETIRED = "RETIRED",
}

export enum BookCondition {
  NEW = "NEW",
  GOOD = "GOOD",
  FAIR = "FAIR",
  POOR = "POOR",
  DAMAGED = "DAMAGED",
}

export enum ReservationStatus {
  PENDING = "PENDING",
  APPROVED = "APPROVED",
  READY_FOR_PICKUP = "READY_FOR_PICKUP",
  FULFILLED = "FULFILLED",
  EXPIRED = "EXPIRED",
  CANCELLED = "CANCELLED",
  REJECTED = "REJECTED",
}

export enum FineStatus {
  UNPAID = "UNPAID",
  PARTIALLY_PAID = "PARTIALLY_PAID",
  PAID = "PAID",
  WAIVED = "WAIVED",
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  errors?: Array<{ field?: string; message: string }>;
}