import http from "http";
import { Server as SocketIOServer } from "socket.io";
import { app } from "./app";
import { env } from "./config/env";
import { prisma } from "./config/prisma";
import { startReminderScheduler, stopReminderScheduler } from "./services/reminder.service";

const httpServer = http.createServer(app);

export const io = new SocketIOServer(httpServer, {
  cors: {
    origin: env.FRONTEND_URL,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

io.on("connection", (socket) => {
  socket.on("join:user", (userId: string) => {
    if (userId) socket.join(`user:${userId}`);
  });
});

httpServer.listen(env.PORT, () => {
  console.log(`🚀 HETC CLMS API & WebSocket running on http://localhost:${env.PORT}`);
  console.log(`📘 Swagger API Docs available at http://localhost:${env.PORT}/api/v1/docs`);
  try {
    startReminderScheduler();
  } catch (err) {
    console.warn("[reminders] Scheduler did not start:", err);
  }
});

const shutdown = async () => {
  console.log("Shutting down gracefully...");
  stopReminderScheduler();
  io.close();
  httpServer.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
