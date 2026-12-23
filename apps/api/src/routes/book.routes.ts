import { Router, Request, Response, NextFunction } from "express";
import { RoleName } from "@prisma/client";
import {
  addCopiesSchema,
  createBookCatalogSchema,
  updateBookCatalogSchema,
  updateCopyStatusSchema,
} from "@bpcit-clms/shared";
import { authenticate, authorizeRoles } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import * as bookService from "../services/book.service";

export const bookRouter = Router();
bookRouter.use(authenticate);

// Search & filter book catalog (all authenticated users)
bookRouter.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await bookService.searchBooks({
      q: req.query.q as string | undefined,
      departmentId: req.query.departmentId as string | undefined,
      categoryId: req.query.categoryId as string | undefined,
      semester: req.query.semester ? Number(req.query.semester) : undefined,
      availableOnly: req.query.availableOnly === "true",
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 12,
      sortBy: req.query.sortBy as "title" | "newest" | "publicationYear" | "relevance" | undefined,
    });

    res.status(200).json({
      success: true,
      message: "Books retrieved",
      data: result.items,
      meta: result.meta,
    });
  } catch (err) {
    next(err);
  }
});

// Instant search suggestions (must be registered before /:id)
bookRouter.get("/suggest", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = (req.query.q as string) || "";
    const limit = req.query.limit ? Number(req.query.limit) : 8;
    const suggestions = await bookService.suggestBooks(q, limit);
    res.status(200).json({
      success: true,
      message: "Search suggestions retrieved",
      data: suggestions,
    });
  } catch (err) {
    next(err);
  }
});

// Get single book details + all physical copies
bookRouter.get("/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const book = await bookService.getBookDetails(req.params.id);
    res.status(200).json({
      success: true,
      message: "Book details retrieved",
      data: book,
    });
  } catch (err) {
    next(err);
  }
});

// Create new book catalog entry (Librarian / Super Admin)
bookRouter.post(
  "/",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  validateBody(createBookCatalogSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const book = await bookService.createBookCatalog(req.body, req.user!.id);
      res.status(201).json({
        success: true,
        message: "Book added to catalog",
        data: book,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Update book catalog metadata
bookRouter.patch(
  "/:id",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  validateBody(updateBookCatalogSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const book = await bookService.updateBookCatalog(req.params.id, req.body, req.user!.id);
      res.status(200).json({
        success: true,
        message: "Book catalog updated",
        data: book,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Add physical copies to an existing catalog title
bookRouter.post(
  "/:id/copies",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  validateBody(addCopiesSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const copies = await bookService.addCopiesToCatalog(
        req.params.id,
        req.body,
        req.user!.id
      );
      res.status(201).json({
        success: true,
        message: `${copies.length} physical copy/copies added`,
        data: copies,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Update physical copy status (damaged, lost, maintenance, retired)
bookRouter.patch(
  "/copies/:copyId",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  validateBody(updateCopyStatusSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const copy = await bookService.updateCopyStatus(
        req.params.copyId,
        req.body,
        req.user!.id
      );
      res.status(200).json({
        success: true,
        message: "Physical copy updated",
        data: copy,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Soft-delete / archive catalog record
bookRouter.delete(
  "/:id",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await bookService.softDeleteBookCatalog(req.params.id, req.user!.id);
      res.status(200).json({
        success: true,
        message: "Book archived successfully",
      });
    } catch (err) {
      next(err);
    }
  }
);
