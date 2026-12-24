import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import compression from "compression";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env";
import { prisma } from "./config/prisma";
import { openApiSpec } from "./config/swagger";
import { apiRateLimiter } from "./middleware/rateLimiter";
import { ApiError } from "./utils/apiError";
import { authRouter } from "./routes/auth.routes";
import { userRouter } from "./routes/user.routes";
import { academicRouter } from "./routes/academic.routes";
import { dashboardRouter } from "./routes/dashboard.routes";
import { bookRouter } from "./routes/book.routes";
import { metadataRouter } from "./routes/metadata.routes";
import { scannerRouter } from "./routes/scanner.routes";
import { circulationRouter } from "./routes/circulation.routes";
import { reservationRouter } from "./routes/reservation.routes";
import { fineRouter } from "./routes/fine.routes";
import { notificationRouter } from "./routes/notification.routes";
import { announcementRouter } from "./routes/announcement.routes";
import { analyticsRouter } from "./routes/analytics.routes";
import { settingsRouter } from "./routes/settings.routes";
import { clearanceRouter } from "./routes/clearance.routes";

export const app = express();

app.use(helmet());
app.use(compression({ threshold: 1024 }));
app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.use("/api", apiRateLimiter);

app.get("/api/v1/health", async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      success: true,
      message: "HETC Central Library API is healthy",
      data: {
        service: "bpcit-clms-api",
        database: "connected",
        timestamp: new Date().toISOString(),
      },
    });
  } catch {
    res.status(503).json({
      success: false,
      message: "Database connection failed",
      data: { service: "bpcit-clms-api", database: "disconnected" },
    });
  }
});

// Swagger API Documentation
app.use("/api/v1/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));

// Feature Routers
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/users", userRouter);
app.use("/api/v1/academic", academicRouter);
app.use("/api/v1/dashboard", dashboardRouter);
app.use("/api/v1/books", bookRouter);
app.use("/api/v1/metadata", metadataRouter);
app.use("/api/v1/scanner", scannerRouter);
app.use("/api/v1/circulation", circulationRouter);
app.use("/api/v1/reservations", reservationRouter);
app.use("/api/v1/fines", fineRouter);
app.use("/api/v1/notifications", notificationRouter);
app.use("/api/v1/announcements", announcementRouter);
app.use("/api/v1/analytics", analyticsRouter);
app.use("/api/v1/settings", settingsRouter);
app.use("/api/v1/clearance", clearanceRouter);

app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
  });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.errors ? { errors: err.errors } : {}),
    });
    return;
  }

  console.error("[API Error]:", err.message);
  res.status(500).json({
    success: false,
    message: env.NODE_ENV === "production" ? "Internal server error" : err.message,
  });
});
