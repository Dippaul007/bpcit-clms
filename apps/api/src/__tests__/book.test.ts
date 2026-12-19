import { describe, it, expect } from "vitest";
import { createBookCatalogSchema, addCopiesSchema } from "@bpcit-clms/shared";
import { formatCatalogCode, formatCopyCode } from "../services/idGenerator.service";

describe("Phase 4: Book Catalog & Unique Copy ID Tests", () => {
  it("formats catalog and physical copy IDs deterministically", () => {
    process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://localhost:5432/test";
    process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "test_access_secret_123456";
    process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "test_refresh_secret_123456";

    expect(formatCatalogCode(1)).toBe("BOOK-000001");
    expect(formatCatalogCode(125)).toBe("BOOK-000125");
    expect(formatCopyCode(2026, 1)).toBe("BPCIT-2026-000001");
    expect(formatCopyCode(2026, 42)).toBe("BPCIT-2026-000042");
  });

  it("validates book catalog creation input", () => {
    const valid = createBookCatalogSchema.safeParse({
      title: "Operating System Concepts",
      isbn13: "9781119800361",
      authorIds: ["auth_1"],
      categoryIds: ["cat_1"],
    });
    expect(valid.success).toBe(true);

    const missingAuthor = createBookCatalogSchema.safeParse({
      title: "Operating System Concepts",
      authorIds: [],
    });
    expect(missingAuthor.success).toBe(false);
  });

  it("rejects adding 0 or >100 copies in a single batch", () => {
    expect(addCopiesSchema.safeParse({ quantity: 0, branchId: "b1" }).success).toBe(false);
    expect(addCopiesSchema.safeParse({ quantity: 101, branchId: "b1" }).success).toBe(false);
    expect(addCopiesSchema.safeParse({ quantity: 5, branchId: "b1" }).success).toBe(true);
  });
});
