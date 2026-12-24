import { Router, Request, Response, NextFunction } from "express";
import { RoleName } from "@prisma/client";
import { createMetadataNameSchema } from "@bpcit-clms/shared";
import { prisma } from "../config/prisma";
import { authenticate, authorizeRoles } from "../middleware/auth";
import { validateBody } from "../middleware/validate";

export const metadataRouter = Router();
metadataRouter.use(authenticate);

// Combined lookup for dropdowns (departments, authors, publishers, categories, branches & shelves)
metadataRouter.get("/all", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [departments, authors, publishers, categories, branches] = await Promise.all([
      prisma.department.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
      prisma.author.findMany({ orderBy: { name: "asc" } }),
      prisma.publisher.findMany({ orderBy: { name: "asc" } }),
      prisma.category.findMany({ orderBy: { name: "asc" } }),
      prisma.libraryBranch.findMany({
        where: { isActive: true },
        include: { shelves: { orderBy: { code: "asc" } } },
        orderBy: { name: "asc" },
      }),
    ]);

    res.set("Cache-Control", "private, max-age=120, stale-while-revalidate=300");
    res.status(200).json({
      success: true,
      message: "Library metadata retrieved",
      data: { departments, authors, publishers, categories, branches },
    });
  } catch (err) {
    next(err);
  }
});

metadataRouter.post(
  "/authors",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  validateBody(createMetadataNameSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const author = await prisma.author.upsert({
        where: { name: req.body.name },
        update: {},
        create: { name: req.body.name },
      });
      res.status(201).json({ success: true, message: "Author saved", data: author });
    } catch (err) {
      next(err);
    }
  }
);

metadataRouter.post(
  "/publishers",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  validateBody(createMetadataNameSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const publisher = await prisma.publisher.upsert({
        where: { name: req.body.name },
        update: {},
        create: { name: req.body.name },
      });
      res.status(201).json({ success: true, message: "Publisher saved", data: publisher });
    } catch (err) {
      next(err);
    }
  }
);

metadataRouter.post(
  "/categories",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  validateBody(createMetadataNameSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const slug = req.body.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
      const category = await prisma.category.upsert({
        where: { slug },
        update: {},
        create: { name: req.body.name, slug },
      });
      res.status(201).json({ success: true, message: "Category saved", data: category });
    } catch (err) {
      next(err);
    }
  }
);
