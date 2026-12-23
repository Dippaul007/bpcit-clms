import { Router, Request, Response, NextFunction } from "express";
import { prisma } from "../config/prisma";

export const academicRouter = Router();

// Public endpoint so the student registration form can load BPCIT departments, courses & semesters
academicRouter.get("/structure", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const departments = await prisma.department.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      include: {
        courses: {
          orderBy: { name: "asc" },
          include: {
            semesters: {
              orderBy: { number: "asc" },
            },
          },
        },
      },
    });

    res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
    res.status(200).json({
      success: true,
      message: "Academic structure retrieved",
      data: departments,
    });
  } catch (err) {
    next(err);
  }
});
